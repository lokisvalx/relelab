'use strict';
const PhotoTrace = (() => {
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function inkFromRGBA(data,threshold){
  const ink=new Uint8Array(data.length/4);
  for(let i=0;i<ink.length;i++){
   const j=i*4,alpha=data[j+3]/255;
   const shade=(data[j]*.299+data[j+1]*.587+data[j+2]*.114)*alpha+255*(1-alpha);
   ink[i]=shade<threshold?1:0;
  }
  return ink;
 }
 function omit(ink,width,height,boxes){
  const copy=ink.slice();
  for(const b of boxes){
   const x1=clamp(Math.floor(b.x),0,width),x2=clamp(Math.ceil(b.x+b.w),0,width);
   for(let y=clamp(Math.floor(b.y),0,height);y<clamp(Math.ceil(b.y+b.h),0,height);y++)copy.fill(0,y*width+x1,y*width+x2);
  }
  return copy;
 }
 function lines(ink,width,height,minimum=12){
  const result=[];
  for(const axis of ['h','v']){
   const tracks=axis==='h'?height:width,length=axis==='h'?width:height;
   let active=[];
   for(let p=0;p<tracks;p++){
    const next=[];
    for(let x=0;x<length;){
     const present=i=>ink[axis==='h'?p*width+i:i*width+p];
     if(!present(x)){x++;continue;}
     const a=x++;
     while(x<length&&present(x))x++;
     const b=x-1;
     if(b-a+1<minimum)continue;
     const previous=active.find(t=>!t.used&&Math.abs(t.lastA-a)<=5&&Math.abs(t.lastB-b)<=5);
     if(previous){
      previous.used=true;
      next.push({...previous,used:false,lastA:a,lastB:b,last:p,a:Math.min(previous.a,a),b:Math.max(previous.b,b)});
     }else next.push({axis,first:p,last:p,a,b,lastA:a,lastB:b});
    }
    for(const t of active)if(!t.used&&t.last-t.first<10)result.push({...t,p:Math.round((t.first+t.last)/2)});
    active=next;
   }
   for(const t of active)if(t.last-t.first<10)result.push({...t,p:Math.round((t.first+t.last)/2)});
  }
  return result.filter(t=>t.b-t.a>=minimum-1);
 }
 function signature(ink,width,height,box){
  const n=20, out=new Float32Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   let count=0,total=0;
   for(let dy=0;dy<3;dy++)for(let dx=0;dx<3;dx++){
    const x=Math.floor(box.x+box.w*(i+(dx+.5)/3)/n),y=Math.floor(box.y+box.h*(j+(dy+.5)/3)/n);
    if(x>=0&&x<width&&y>=0&&y<height){count+=ink[y*width+x];total++;}
   }
   out[j*n+i]=total?count/total:0;
  }
  return out;
 }
 function similarity(a,b){
  let common=0,sizeA=0,sizeB=0;
  for(let i=0;i<a.length;i++){
   common+=Math.min(a[i],b[i]);sizeA+=a[i];sizeB+=b[i];
  }
  return sizeA+sizeB>0?2*common/(sizeA+sizeB):0;
 }
 function dotAt(ink,width,height,x,y,h,v){
  const horizontal=Math.ceil((h.last-h.first+1)/2),vertical=Math.ceil((v.last-v.first+1)/2);
  let quadrants=0;
  for(const sy of [-1,1])for(const sx of [-1,1]){
   let hit=0;
   for(let j=horizontal+1;j<=horizontal+2;j++)for(let i=vertical+1;i<=vertical+2;i++){
    const px=x+sx*i,py=y+sy*j;
    if(px>=0&&px<width&&py>=0&&py<height)hit+=ink[py*width+px];
   }
   if(hit>=2)quadrants++;
  }
  return quadrants>=3;
 }
 function components(ink,width,height){
  const sparse=ink.slice(), limit=Math.max(28,Math.round(Math.max(width,height)*.05));
  for(const line of lines(ink,width,height,limit))for(let j=line.first;j<=line.last;j++){
   for(let i=line.a;i<=line.b;i++)sparse[line.axis==='h'?j*width+i:i*width+j]=0;
  }
  const boxes=[], pending=new Int32Array(width*height);
  for(let i=0;i<sparse.length;i++){
   if(!sparse[i])continue;
   sparse[i]=0;pending[0]=i;
   let length=1,x0=width,y0=height,x1=0,y1=0;
   for(let j=0;j<length;j++){
    const p=pending[j],x=p%width,y=Math.floor(p/width);
    x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
     if(x+dx<0||x+dx>=width||y+dy<0||y+dy>=height)continue;
     const next=p+dy*width+dx;
     if(sparse[next]){sparse[next]=0;pending[length++]=next;}
    }
   }
   const w=x1-x0+1,h=y1-y0+1;
   if(length>=22&&w>=9&&h>=8&&w<width/3&&h<height/3)boxes.push({x:x0,y:y0,w,h});
  }
  return boxes.slice(0,240);
 }
 function trace(ink,width,height,terminals,masks){
  const raster=omit(ink,width,height,masks);
  const found=lines(raster,width,height,Math.max(8,Math.round(Math.max(width,height)/130)));
  const segments=found.length<=1800?found:[];
  const nodes=[],adj=[];
  const add=(x,y,terminal=null)=>{const i=nodes.length;nodes.push({x,y,terminal});adj.push(new Set());return i;};
  const join=(a,b)=>{if(a!==b){adj[a].add(b);adj[b].add(a);}};
  const point=(s,t)=>s.axis==='h'?{x:t,y:s.p}:{x:s.p,y:t};
  for(const s of segments)s.points=new Map();
  function at(s,t){
   t=clamp(Math.round(t),s.a,s.b);
   if(!s.points.has(t)){const {x,y}=point(s,t);s.points.set(t,add(x,y));}
   return s.points.get(t);
  }
  const across=segments.filter(s=>s.axis==='h'), down=segments.filter(s=>s.axis==='v');
  for(const h of across)for(const v of down){
   const x=v.p,y=h.p,gap=3;
   if(x<h.a-gap||x>h.b+gap||y<v.a-gap||y>v.b+gap)continue;
   const hEnd=Math.min(Math.abs(h.a-x),Math.abs(h.b-x))<=gap;
   const vEnd=Math.min(Math.abs(v.a-y),Math.abs(v.b-y))<=gap;
   if(hEnd||vEnd||dotAt(raster,width,height,x,y,h,v))join(at(h,x),at(v,y));
  }
  for(const list of [across,down])for(let i=0;i<list.length;i++){
   const a=list[i];
   for(let j=i+1;j<list.length;j++){
    const b=list[j];
    if(Math.abs(a.p-b.p)>2)continue;
    const left=a.a<=b.a?a:b,right=left===a?b:a;
    if(Math.abs(left.b-right.a)<=3)join(at(left,left.b),at(right,right.a));
   }
  }
  const terminalNodes=[];
  for(const terminal of terminals){
   let best=null;
   for(const s of segments){
    const t=s.axis==='h'?terminal.x:terminal.y;
    const coordinate=clamp(t,s.a,s.b), target=point(s,coordinate);
    const d=distance(terminal,target);
    const along=terminal.dx*(target.x-terminal.x)+terminal.dy*(target.y-terminal.y);
    if(d>terminal.radius||along< -3)continue;
    const penalty=(s.axis==='h'?Math.abs(terminal.dy):Math.abs(terminal.dx))*4;
    const cost=d+penalty;
    if(!best||cost<best.cost)best={s,coordinate,cost};
   }
   const node=add(terminal.x,terminal.y,terminal);
   terminalNodes.push(node);
   if(best)join(node,at(best.s,best.coordinate));
  }
  for(const s of segments){
   const list=[...s.points].sort(([a],[b])=>a-b);
   for(let i=1;i<list.length;i++)join(list[i-1][1],list[i][1]);
  }
  for(let a=0;a<nodes.length;a++){
   if(nodes[a].terminal)continue;
   for(const b of adj[a]){
    if(nodes[b].terminal||distance(nodes[a],nodes[b])>2)continue;
    for(const neighbor of adj[b]){
     adj[neighbor].delete(b);
     if(neighbor!==a)join(a,neighbor);
    }
    adj[b].clear();
   }
  }
  const visited=new Set(), nets=[];
  for(const origin of terminalNodes){
   if(visited.has(origin))continue;
   const tree=new Map([[origin,-1]]), queue=[origin], tips=[];
   visited.add(origin);
   for(let i=0;i<queue.length;i++){
    const a=queue[i];
    if(nodes[a].terminal)tips.push(a);
    for(const b of adj[a])if(!visited.has(b)){visited.add(b);tree.set(b,a);queue.push(b);}
   }
   if(tips.length<2)continue;
   const included=new Set([origin]), edges=new Map();
   for(const tip of tips){
    for(let i=tip;!included.has(i);i=tree.get(i)){
     included.add(i);
     const p=tree.get(i);
     if(!edges.has(i))edges.set(i,[]);
     if(!edges.has(p))edges.set(p,[]);
     edges.get(i).push(p);edges.get(p).push(i);
    }
   }
   const branch=new Set([...included].filter(i=>nodes[i].terminal||edges.get(i).length!==2));
   const pairs=[],done=new Set();
   for(const start of branch)for(const next of edges.get(start)){
    if(done.has(start+':'+next))continue;
    let p=start,i=next;
    const path=[nodes[start]];
    while(!branch.has(i)){
     path.push(nodes[i]);const following=edges.get(i).find(x=>x!==p);p=i;i=following;
    }
    done.add(i+':'+p);
    path.push(nodes[i]);
    pairs.push(path);
   }
   nets.push({terminals:tips.map(i=>nodes[i].terminal),paths:pairs});
  }
  return {nets,unconnected:terminalNodes.filter(i=>!nets.some(net=>net.terminals.includes(nodes[i].terminal))).length,tooMany:found.length>1800};
 }
 return {inkFromRGBA,omit,lines,signature,similarity,components,trace};
})();
