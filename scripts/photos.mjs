import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {root} from './editorial.mjs';
export function photoFormat(buf){
 if(buf.length<12)throw Error('Immagine non valida.');
 if(buf[0]===0xff&&buf[1]===0xd8&&buf[2]===0xff)return 'jpg';
 if(buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'png';
 if(buf.toString('ascii',0,4)==='RIFF'&&buf.toString('ascii',8,12)==='WEBP')return 'webp';
 throw Error('Sono ammessi solo file JPG, PNG e WebP.');
}
export async function storePhoto(data){
 if(typeof data!=='string'||!data||data.length>3_000_000||!/^[A-Za-z0-9+/]+={0,2}$/.test(data))throw Error('Foto non valida o troppo grande (massimo 2 MB).');
 const buf=Buffer.from(data,'base64');
 if(buf.length>2*1024*1024)throw Error('Foto troppo grande (massimo 2 MB).');
 const ext=photoFormat(buf);
 const name='foto-'+createHash('sha256').update(buf).digest('hex').slice(0,24)+'.'+ext;
 const f=path.join(root,'assets',name);
 try{await fs.writeFile(f,buf,{flag:'wx'})}catch(err){if(err.code!=='EEXIST')throw err}
 return '/assets/'+name;
}
