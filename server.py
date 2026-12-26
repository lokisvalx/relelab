#!/usr/bin/env python3
import http.server
import socketserver
import os
import webbrowser
import threading

PORT = 8000
DIRECTORY = "dist"

class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=DIRECTORY, **kwargs)

def run():
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    with socketserver.TCPServer(("", PORT), Handler) as httpd:
        url = f"http://localhost:{PORT}"
        print(f" РелеЛаб запущен!")
        print(f" Локальный сервер доступен по адресу: {url}")
        print(" Нажмите Ctrl+C в терминале для остановки сервера.")
        threading.Timer(0.5, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\n Сервер остановлен.")

if __name__ == "__main__":
    run()
