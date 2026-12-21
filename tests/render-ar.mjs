// Run on macOS with the USD command line tools. Generates the native AR
// assets, including mirrored apartments, from the same source as the site.
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { validateBytes } from 'gltf-validator';
const assets=fileURLToPath(new URL('../site/assets/',import.meta.url));
const dest=assets+'ar/';
const work=await mkdtemp(tmpdir()+'/gg-ar-');
await mkdir(dest,{recursive:true});
const binary=(data,Type)=>{
  const buf=Buffer.from(data,'base64');
  return new Type(buf.buffer,buf.byteOffset,buf.length/4);
};
function uint(n) { const b=Buffer.alloc(4); b.writeUInt32LE(n); return b; }
function pad(b,c=0) {return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,c)]);}

async function glb(name,{pos,norm,uv,faces,image}) {
  const buffers=[],bufferViews=[],accessors=[];
  let bytes=0;
  function add(data,target) {
    const b=Buffer.from(data.buffer,data.byteOffset,data.byteLength);
    bufferViews.push({buffer:0,byteOffset:bytes,byteLength:b.length,target});
    buffers.push(pad(b)); bytes+=buffers.at(-1).length;
  }
  const min=[Infinity,Infinity,Infinity], max=min.map(v=>-v);
  for(let i=0;i<pos.length;i++) {
    min[i%3]=Math.min(min[i%3],pos[i]);max[i%3]=Math.max(max[i%3],pos[i]);
  }
  const small=pos.length/3<65536;
  for(const [stream,size,type] of [[pos,3,'VEC3'],[norm,3,'VEC3'],[uv,2,'VEC2'],[small?new Uint16Array(faces):faces,1,'SCALAR']]) {
    accessors.push({bufferView:bufferViews.length,componentType:size===1?(small?5123:5125):5126,
      count:stream.length/size,type,...(stream===pos?{min,max}:{})});
    add(stream,size===1?34963:34962);
  }
  add(image);
  const doc={
    asset:{version:'2.0',generator:'Gracious Gardens apartment models'},
    scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0,name}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,TEXCOORD_0:2},indices:3,material:0}]}],
    materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.74}}],
    textures:[{source:0}],images:[{bufferView:4,mimeType:'image/jpeg'}],accessors,bufferViews,buffers:[{byteLength:bytes}]
  };
  const json=pad(Buffer.from(JSON.stringify(doc)),32);
  const glb=Buffer.concat([Buffer.from('glTF'),uint(2),uint(28+json.length+bytes),
    uint(json.length),Buffer.from('JSON'),json,uint(bytes),Buffer.from('BIN\0'),...buffers]);
  const report=await validateBytes(glb);
  if(report.issues.numErrors||report.issues.numWarnings) throw Error(JSON.stringify(report.issues.messages.slice(0,4)));
  await writeFile(dest+name+'.glb',glb);
}

function vectors(values,n,flipV=false) {
  const result=[];
  for(let i=0;i<values.length;i+=n) {
    const tuple=[];
    for(let j=0;j<n;j++) tuple.push(+(flipV&&j===1?1-values[i+j]:values[i+j]).toFixed(7));
    result.push('('+tuple.join(',')+')');
  }
  return result.join(',');
}
async function usdz(name,{pos,norm,uv,faces,image}) {
  const usd=`#usda 1.0
(
    defaultPrim = "Apartment"
    metersPerUnit = 1
    upAxis = "Y"
)
def Xform "Apartment" {
    def Mesh "Model" (
        prepend apiSchemas = ["MaterialBindingAPI"]
    ) {
        rel material:binding = </Apartment/Finishes>
        uniform token subdivisionScheme = "none"
        int[] faceVertexCounts = [${new Array(faces.length/3).fill(3).join(',')}]
        int[] faceVertexIndices = [${faces.join(',')}]
        point3f[] points = [${vectors(pos,3)}]
        normal3f[] normals = [${vectors(norm,3)}] (interpolation = "vertex")
        texCoord2f[] primvars:st = [${vectors(uv,2,true)}] (interpolation = "vertex")
    }
    def Material "Finishes" {
        token outputs:surface.connect = </Apartment/Finishes/Surface.outputs:surface>
        def Shader "Surface" {
            uniform token info:id = "UsdPreviewSurface"
            color3f inputs:diffuseColor.connect = </Apartment/Finishes/Atlas.outputs:rgb>
            float inputs:roughness = 0.74
            token outputs:surface
        }
        def Shader "UV" {
            uniform token info:id = "UsdPrimvarReader_float2"
            string inputs:varname = "st"
            float2 outputs:result
        }
        def Shader "Atlas" {
            uniform token info:id = "UsdUVTexture"
            asset inputs:file = @finishes.jpg@
            token inputs:sourceColorSpace = "sRGB"
            float2 inputs:st.connect = </Apartment/Finishes/UV.outputs:result>
            float3 outputs:rgb
        }
    }
}`;
  await writeFile(work+'/finishes.jpg',image);
  await writeFile(work+'/model.usda',usd);
  const run=(cmd,...args)=>execFileSync(cmd,args,{cwd:work,encoding:'utf8',maxBuffer:2e6});
  run('usdcat','model.usda','-o','model.usdc');
  const file=dest+name+'.usdz';
  await rm(file,{force:true});
  run('usdzip',file,'model.usdc','finishes.jpg');
  run('usdchecker','--arkit',file);
}

const browser=await chromium.launch({channel:'chrome'});
try {
  // The mobile texture atlas uses the compact material set.
  const page=await browser.newPage({hasTouch:true});
  await page.route('**/*',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/') return route.fulfill({contentType:'text/html',body:'<!doctype html><body>'});
    if(path==='/mesh.js'||path==='/simplifier.js') {
      const file=path==='/mesh.js'?'ar-mesh.mjs':'node_modules/meshoptimizer/meshopt_simplifier.js';
      return route.fulfill({path:fileURLToPath(new URL(file,import.meta.url)),contentType:'text/javascript'});
    }
    if(/^\/assets\/(?:materials\/)?[\w-]+\.(js|png|webp)$/.test(path)) return route.fulfill({path:assets+path.slice(8)});
    return route.abort();
  });
  await page.goto('http://localhost/');
  const codes=await page.evaluate(async()=>Object.keys((await import('/assets/housing.js')).layouts));
  for(const code of codes) {
    if(process.argv[2] && process.argv[2]!==code) continue;
    const data=await page.evaluate(async code=>(await import('/mesh.js')).buildModel(code),code);
    const mesh={pos:binary(data.pos,Float32Array),norm:binary(data.norm,Float32Array),uv:binary(data.uv,Float32Array),
      faces:binary(data.faces,Uint32Array),image:Buffer.from(data.image,'base64')};
    console.log(code,mesh.pos.length/3,'vertices,',mesh.faces.length/3,'triangles');
    for(const mirrored of [false,true]) {
      if(mirrored) {
        for(let i=0;i<mesh.pos.length;i+=3) {mesh.pos[i]*=-1;mesh.norm[i]*=-1;}
        mesh.faces.reverse();
      }
      const key=code+(mirrored?'-mirror':'');
      await glb(key,mesh);
      await usdz(key,mesh);
    }
  }
} finally {
  await browser.close();
  await rm(work,{recursive:true,force:true});
}
