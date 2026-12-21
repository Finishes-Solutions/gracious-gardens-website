// Work in the unit's drawing coordinates. Both manual and point-to-walk
// movement use the same obstacle clearances, including open door leaves.
const radius = .115;
const cell = .06;
const distance = (a,b) => Math.hypot(b.x-a.x,b.z-a.z);
const between = (a,b,t) => ({x:a.x+t*(b.x-a.x),z:a.z+t*(b.z-a.z)});

export function buildPaths(unit) {
  const left = -unit.width/2, top = -unit.depth/2;
  const width = Math.ceil((unit.width+1.15)/cell), height = Math.ceil(unit.depth/cell);
  const count = width*height;
  const free = new Uint8Array(count);
  const point = i => ({x:left+(i%width)*cell, z:top+Math.floor(i/width)*cell});
  const obstacles=unit.colliders.map(({x,z,w,d})=>({
    x0:x-w/2-radius,x1:x+w/2+radius,z0:z-d/2-radius,z1:z+d/2+radius
  }));
  function clear(x,z) {
    return unit.footprint.some(r => x>=r.x0 && x<=r.x1 && z>=r.z0 && z<=r.z1) &&
      !obstacles.some(r=>x>r.x0 && x<r.x1 && z>r.z0 && z<r.z1);
  }
  // Test the whole segment. Sampling at intervals can skip a corner and
  // leave the walker inside furniture when the next click interrupts a walk.
  function visible(a,b) {
    const dx=b.x-a.x,dz=b.z-a.z;
    function interval({x0,x1,z0,z1},solid) {
      if (!dx && (solid ? a.x<=x0 || a.x>=x1 : a.x<x0 || a.x>x1)) return;
      if (!dz && (solid ? a.z<=z0 || a.z>=z1 : a.z<z0 || a.z>z1)) return;
      const enter=Math.max(0,dx?((dx>0?x0:x1)-a.x)/dx:0,dz?((dz>0?z0:z1)-a.z)/dz:0);
      const exit=Math.min(1,dx?((dx>0?x1:x0)-a.x)/dx:1,dz?((dz>0?z1:z0)-a.z)/dz:1);
      if(enter<exit) return {enter,exit};
    }
    if(obstacles.some(r=>interval(r,true))) return false;
    // The apartment outline can be a union of overlapping rectangles.
    const spans=unit.footprint.map(r=>interval(r,false)).filter(Boolean);
    let covered=0;
    for(const {enter,exit} of spans.sort((p,q)=>p.enter-q.enter)) {
      if(enter>covered) return false;
      covered=Math.max(covered,exit);
    }
    return covered===1;
  }
  let ready=false;
  function route(start,end) {
    const open=clear(end.x,end.z);
    if(open && visible(start,end)) return [end];
    if(!ready) {
      for(let i=0;i<count;i++) { const p=point(i); free[i]=Number(clear(p.x,p.z)); }
      ready=true;
    }
    // Find the nearest *reachable* spot to a tap on a chair, wall or floor.
    let root=-1, shortest=Infinity;
    const col=Math.round((start.x-left)/cell), row=Math.round((start.z-top)/cell);
    for(let j=-2;j<=2;j++) for(let k=-2;k<=2;k++) {
      const i=col+k+(row+j)*width;
      if(!free[i]) continue;
      const p=point(i), d=distance(start,p);
      if(d<shortest && visible(start,p)) {root=i;shortest=d;}
    }
    if(root<0) return [];
    const prev=new Int32Array(count).fill(-1), queue=new Int32Array(count);
    prev[root]=root; queue[0]=root;
    let best=root, score=Infinity;
    for(let read=0,write=1;read<write;read++) {
      const i=queue[read];
      const d=distance(end,point(i));
      if(d<score) {best=i;score=d;}
      if(score<cell*.55) break;
      for(const step of [-1,1,-width,width]) {
        const next=i+step;
        if(!free[next] || prev[next]!==-1 || (Math.abs(step)===1 && Math.floor(next/width)!==Math.floor(i/width))) continue;
        prev[next]=i;queue[write++]=next;
      }
    }
    if(score>1.15) return [];
    const path=open && visible(point(best),end) ? [end] : [];
    for(let i=best;i!==root;i=prev[i]) path.push(point(i));
    // An interrupted walk may be off-grid on the other side of a corner.
    path.push(point(root));
    // Shortcut a grid path to long straight segments through free space.
    const result=[];
    let origin=start;
    // The predecessor chain runs from the destination back to the start.
    // Take the farthest visible waypoint and keep only the path ahead.
    while(path.length) {
      const next=path.findIndex(p=>visible(origin,p));
      if(next<0) return [];
      origin=path[next];
      result.push(origin);
      path.length=next;
    }
    return result;
  }
  return {route,clear};
}

export function walkingControls(wake) {
  let navigation, destinations=[], stickX=0, stickY=0, step=0, pressed=0, elapsed=0;
  const held=new Set();
  function stop() {
    held.clear(); destinations=[]; stickX=stickY=step=pressed=elapsed=0;
  }
  function hold(key,down) {
    if(down) {held.add(key);destinations=[];step=0;}
    else held.delete(key);
    wake();
  }
  function stick(x,y) {
    stickX=x;stickY=y;
    if(x||y) {destinations=[];step=pressed=0;}
    wake();
  }
  function arrow(direction,down) {
    if(down) {
      destinations=[];
      pressed=direction;step=elapsed=0;
    } else if(pressed===direction) {
      // A short tap completes one stride. A sustained hold stops on release.
      if(elapsed<.26) step=pressed*(.94-2.2*elapsed);
      pressed=0;
    }
    wake();
  }
  function aim(position,target,instant) {
    const route=navigation.route(position,target);
    if(!route.length || distance(position,route.at(-1))<.03) return false;
    stop();
    destinations=route;
    if (instant) {
      Object.assign(position,destinations.at(-1));
      destinations=[];
    }
    wake();
    return true;
  }
  function advance(position,yaw,dt) {
    const key=k=>Number(held.has(k));
    yaw+=(key('ArrowLeft')-key('ArrowRight'))*dt*1.92;
    if(destinations.length) {
      let travel=dt*2.6;
      while(travel>0 && destinations.length) {
        const target=destinations[0], gap=distance(position,target);
        if(gap<=travel) {Object.assign(position,target);destinations.shift();travel-=gap;}
        else {Object.assign(position,between(position,target,travel/gap));break;}
      }
    } else {
      if (pressed) elapsed+=dt;
      const stride=Math.sign(step)*Math.min(Math.abs(step),dt*2.2);
      step-=stride;
      const f=key('w')+key('ArrowUp')-key('s')-key('ArrowDown')+stickY+pressed+stride/(dt*2.2);
      const r=key('d')-key('a')+stickX;
      const speed=2.2*dt/Math.max(1,Math.hypot(f,r));
      const dx=(Math.cos(yaw)*r-Math.sin(yaw)*f)*speed;
      const dz=(-Math.sin(yaw)*r-Math.cos(yaw)*f)*speed;
      if(dx && navigation.clear(position.x+dx,position.z)) position.x+=dx;
      if(dz && navigation.clear(position.x,position.z+dz)) position.z+=dz;
    }
    if(destinations.length || held.size || pressed || step || stickX || stickY) wake();
    return yaw;
  }
  return {stop,hold,stick,arrow,aim,advance,
    enter(unit,mirror) {
      stop();
      unit.paths ||= buildPaths(unit);
      const local=p=>({x:mirror*p.x,z:p.z});
      navigation={
        clear:(x,z)=>unit.paths.clear(mirror*x,z),
        route:(a,b)=>unit.paths.route(local(a),local(b)).map(local)
      };
    },
    get target(){return destinations.at(-1);}
  };
}
