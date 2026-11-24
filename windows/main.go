package main

import (
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//go:embed web
var embedded embed.FS

var (
	commonDialog = windows.NewLazySystemDLL("comdlg32.dll")
	openDialog   = commonDialog.NewProc("GetOpenFileNameW")
	saveDialog   = commonDialog.NewProc("GetSaveFileNameW")
	dialogError  = commonDialog.NewProc("CommDlgExtendedError")
	messageBox   = windows.NewLazySystemDLL("user32.dll").NewProc("MessageBoxW")
	shellExecute = windows.NewLazySystemDLL("shell32.dll").NewProc("ShellExecuteW")
)

type openFileName struct {
	Size                         uint32
	Owner, Instance              uintptr
	Filter, CustomFilter         *uint16
	MaxCustomFilter, FilterIndex uint32
	File                         *uint16
	MaxFile                      uint32
	FileTitle                    *uint16
	MaxFileTitle                 uint32
	InitialDir, Title            *uint16
	Flags                        uint32
	FileOffset, FileExtension    uint16
	DefaultExt                   *uint16
	CustomData, Hook             uintptr
	TemplateName                 *uint16
	Reserved                     uintptr
	ReservedSize, FlagsEx        uint32
}

func winString(s string) *uint16 {
	value, _ := windows.UTF16PtrFromString(s)
	return value
}

func dialogPath(owner uintptr, save bool, title string) (string, error) {
	var buffer [32768]uint16
	filter := []uint16{}
	for _, field := range []string{"Схемы РелеЛаб", "*.relelab;*.json", "Схема РелеЛаб (*.relelab)", "*.relelab", "JSON (*.json)", "*.json", "Все файлы", "*.*"} {
		value, _ := windows.UTF16FromString(field)
		filter = append(filter, value...)
	}
	filter = append(filter, 0)
	params := openFileName{Owner: owner, Filter: &filter[0], File: &buffer[0], MaxFile: uint32(len(buffer)), Title: winString(title), FilterIndex: 1, Flags: 0x00080000 | 0x00800000 | 0x00000800 | 0x00000008}
	params.Size = uint32(unsafe.Sizeof(params))
	proc := openDialog
	if save {
		params.FilterIndex = 2
		params.Flags |= 0x00000002
		params.DefaultExt = winString("relelab")
		proc = saveDialog
	} else {
		params.Flags |= 0x00001000
	}
	if result, _, _ := proc.Call(uintptr(unsafe.Pointer(&params))); result != 0 {
		return windows.UTF16ToString(buffer[:]), nil
	}
	if code, _, _ := dialogError.Call(); code != 0 {
		return "", fmt.Errorf("Системный диалог завершился с ошибкой 0x%x", code)
	}
	return "", nil
}

func runtimeInstalled() bool {
	const path = `SOFTWARE\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}`
	for _, root := range []registry.Key{registry.CURRENT_USER, registry.LOCAL_MACHINE} {
		for _, flag := range []uint32{registry.WOW64_32KEY, registry.WOW64_64KEY} {
			key, err := registry.OpenKey(root, path, registry.QUERY_VALUE|flag)
			if err != nil {
				continue
			}
			version, _, err := key.GetStringValue("pv")
			key.Close()
			if err == nil && version != "" && version != "0.0.0.0" {
				return true
			}
		}
	}
	return false
}

type desktop struct {
	view       webview2.WebView
	owner      uintptr
	draftPath  string
	launchPath string
	files      map[string]string
	mu         sync.Mutex
}

func (d *desktop) pickFile(save bool, title string) (string, error) {
	type selection struct {
		path string
		err  error
	}
	done := make(chan selection, 1)
	d.view.Dispatch(func() {
		path, err := dialogPath(d.owner, save, title)
		done <- selection{path, err}
	})
	result := <-done
	return result.path, result.err
}

type reply struct {
	ID        string          `json:"id,omitempty"`
	Name      string          `json:"name,omitempty"`
	Data      json.RawMessage `json:"data,omitempty"`
	Error     string          `json:"error,omitempty"`
	Cancelled bool            `json:"cancelled,omitempty"`
}

func opaqueID() string {
	var data [24]byte
	if _, err := rand.Read(data[:]); err != nil {
		panic(err)
	}
	return hex.EncodeToString(data[:])
}

func (d *desktop) remember(path string, data json.RawMessage) reply {
	id := opaqueID()
	d.files[id] = path
	return reply{ID: id, Name: filepath.Base(path), Data: data}
}

func readRequest(r *http.Request, target any) error {
	decoder := json.NewDecoder(io.LimitReader(r.Body, maxScheme+2048))
	return decoder.Decode(target)
}

func (d *desktop) api(action string, r *http.Request) (reply, error) {
	d.mu.Lock()
	defer d.mu.Unlock()
	switch action {
	case "start":
		if d.launchPath != "" {
			path := d.launchPath
			d.launchPath = ""
			data, err := readScheme(path)
			if err != nil {
				return reply{}, err
			}
			return d.remember(path, data), nil
		}
		data, err := readScheme(d.draftPath)
		if errors.Is(err, os.ErrNotExist) {
			return reply{}, nil
		}
		return reply{Data: data}, err
	case "open":
		path, err := d.pickFile(false, "Открыть схему")
		if err != nil || path == "" {
			return reply{Cancelled: path == ""}, err
		}
		data, err := readScheme(path)
		if err != nil {
			return reply{}, err
		}
		return d.remember(path, data), nil
	case "save", "draft":
		var request struct {
			ID   string
			Data json.RawMessage
		}
		if err := readRequest(r, &request); err != nil {
			return reply{}, err
		}
		if len(request.Data) > maxScheme || !json.Valid(request.Data) {
			return reply{}, errors.New("Недопустимые данные схемы")
		}
		if action == "draft" {
			return reply{}, atomicWrite(d.draftPath, request.Data)
		}
		path := d.files[request.ID]
		if path == "" {
			var err error
			path, err = d.pickFile(true, "Сохранить схему")
			if err != nil || path == "" {
				return reply{Cancelled: path == ""}, err
			}
		}
		if err := atomicWrite(path, request.Data); err != nil {
			return reply{}, err
		}
		if request.ID != "" && d.files[request.ID] == path {
			return reply{ID: request.ID, Name: filepath.Base(path)}, nil
		}
		return d.remember(path, nil), nil
	case "external":
		var request struct{ URL string }
		if err := readRequest(r, &request); err != nil {
			return reply{}, err
		}
		u, err := url.Parse(request.URL)
		if err != nil || u.Scheme != "https" || u.Hostname() == "" || u.User != nil {
			return reply{}, errors.New("Ссылка должна начинаться с https://")
		}
		status, _, _ := shellExecute.Call(d.owner, uintptr(unsafe.Pointer(winString("open"))), uintptr(unsafe.Pointer(winString(u.String()))), 0, 0, 1)
		if status <= 32 {
			return reply{}, errors.New("Не удалось открыть ссылку")
		}
		return reply{}, nil
	default:
		return reply{}, errors.New("Неизвестная команда")
	}
}

func main() {
	// The installer uses this mutex to avoid replacing a running executable.
	mutex, err := windows.CreateMutex(nil, false, winString("Local\\ReleLabRunning"))
	if mutex != 0 {
		defer windows.CloseHandle(mutex)
	}
	if err != nil && !errors.Is(err, windows.ERROR_ALREADY_EXISTS) {
		alert(err.Error())
		return
	}
	if !runtimeInstalled() {
		alert("Установите Microsoft Edge WebView2 Runtime и снова запустите РелеЛаб.")
		return
	}
	config, err := os.UserConfigDir()
	if err != nil {
		alert(err.Error())
		return
	}
	dataDir := filepath.Join(config, "ReleLab")
	if err = os.MkdirAll(dataDir, 0700); err != nil {
		alert(err.Error())
		return
	}
	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		alert(err.Error())
		return
	}
	defer listener.Close()
	content, err := fs.Sub(embedded, "web")
	if err != nil {
		alert(err.Error())
		return
	}
	view := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath: filepath.Join(dataDir, "WebView2"), AutoFocus: true,
		WindowOptions: webview2.WindowOptions{Title: "РелеЛаб", Width: 1280, Height: 850, Center: true},
	})
	if view == nil {
		alert("Не удалось запустить Microsoft Edge WebView2.")
		return
	}
	defer view.Destroy()
	d := desktop{view: view, owner: uintptr(view.Window()), draftPath: filepath.Join(dataDir, "draft.relelab"), files: map[string]string{}}
	if len(os.Args) > 1 {
		d.launchPath = os.Args[1]
	}
	host := listener.Addr().String()
	origin := "http://" + host
	prefix := "/" + opaqueID() + "/"
	assets := http.StripPrefix(prefix, http.FileServer(http.FS(content)))
	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host || !strings.HasPrefix(r.URL.Path, prefix) {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		action := strings.TrimPrefix(r.URL.Path, prefix)
		if strings.HasPrefix(action, "api/") {
			if r.Method != http.MethodPost || r.Header.Get("X-ReleLab") != "desktop" || r.Header.Get("Origin") != origin {
				http.Error(w, "Forbidden", http.StatusForbidden)
				return
			}
			response, err := d.api(strings.TrimPrefix(action, "api/"), r)
			if err != nil {
				response = reply{Error: err.Error()}
			}
			w.Header().Set("Content-Type", "application/json; charset=utf-8")
			_ = json.NewEncoder(w).Encode(response)
			return
		}
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
			return
		}
		assets.ServeHTTP(w, r)
	})
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 5 * time.Second}
	go func() { _ = server.Serve(listener) }()
	view.Navigate(origin + prefix)
	view.Run()
	_ = server.Close()
}

func alert(text string) {
	messageBox.Call(0, uintptr(unsafe.Pointer(winString(text))), uintptr(unsafe.Pointer(winString("РелеЛаб"))), 0x10)
}
