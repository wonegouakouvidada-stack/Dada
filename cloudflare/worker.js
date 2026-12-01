const SUPABASE_URL="https://rwpveonpnsalhbykzucn.supabase.co";
const FREE_FILE=10*1024*1024,PREMIUM_FILE=100*1024*1024,FREE_QUOTA=100*1024*1024,PREMIUM_QUOTA=10*1024*1024*1024;
const TYPES={zip:["application/zip","application/x-zip-compressed"],pdf:["application/pdf"],doc:["application/msword"],docx:["application/vnd.openxmlformats-officedocument.wordprocessingml.document"],jpg:["image/jpeg"],jpeg:["image/jpeg"],png:["image/png"],webp:["image/webp"],txt:["text/plain"],csv:["text/csv"],rtf:["application/rtf","text/rtf"],gif:["image/gif"],bmp:["image/bmp"],tif:["image/tiff"],tiff:["image/tiff"],mp4:["video/mp4"],mov:["video/quicktime"],webm:["video/webm"],mp3:["audio/mpeg"],wav:["audio/wav","audio/x-wav"],m4a:["audio/mp4"]};
function out(data,status=200,h={}){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"no-referrer",...h}})}
function cors(origin,env){const list=(env.FRONTEND_ORIGIN||"*").split(",").map(x=>x.trim());const ok=!origin||list.includes("*")||list.includes(origin);return{ok,h:{...(origin&&ok?{"access-control-allow-origin":list.includes("*")?"*":origin}:{}),"access-control-allow-methods":"GET, POST, DELETE, OPTIONS","access-control-allow-headers":"authorization, content-type, x-file-name","access-control-max-age":"86400","vary":"Origin"}}}
async function identity(req,env){const token=req.headers.get("Authorization")||"";if(!token.startsWith("Bearer ")||!env.SUPABASE_PUBLISHABLE_KEY)return null;const r=await fetch(SUPABASE_URL+"/auth/v1/user",{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:token},cache:"no-store"});if(!r.ok)return null;const user=await r.json();return user?.id?{user,token}:null}
async function db(env,token,path,opts={}){return fetch(SUPABASE_URL+"/rest/v1/"+path,{...opts,headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,Authorization:token,Accept:"application/json",...(opts.body?{"content-type":"application/json"}:{}),...(opts.headers||{})},cache:"no-store"})}
async function tier(env,token,uid){const r=await db(env,token,"subscriptions?select=status,plan:plans(code)&user_id=eq."+uid+"&status=eq.active&limit=1");if(!r.ok)return{name:"free",file:FREE_FILE,quota:FREE_QUOTA};const rows=await r.json();const premium=rows.some(x=>["premium_weekly","premium_monthly","premium_yearly"].includes(x.plan?.code));return premium?{name:"premium",file:PREMIUM_FILE,quota:PREMIUM_QUOTA}:{name:"free",file:FREE_FILE,quota:FREE_QUOTA}}
async function used(env,token,uid){let n=0,offset=0;for(;;){const r=await db(env,token,"user_files?select=size_bytes&user_id=eq."+uid+"&status=eq.ready&limit=1000&offset="+offset);if(!r.ok)throw Error("Quota indisponible");const a=await r.json();a.forEach(x=>n+=Number(x.size_bytes||0));if(a.length<1000)break;offset+=a.length;if(offset>100000)throw Error("Trop de fichiers");}return n}
function cleanName(s){return(s||"fichier").replace(/[\\/\\0\\r\\n]/g,"_").replace(/[^a-zA-Z0-9._ -]/g,"_").slice(0,255)||"fichier"}
export default{async fetch(req,env){const u=new URL(req.url),c=cors(req.headers.get("Origin"),env);if(!c.ok)return out({ok:false,error:"Origin not allowed"},403,c.h);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:c.h});
if(req.method==="GET"&&["/health","/api/health"].includes(u.pathname))return out({ok:true,service:"DADA WORLD",storage:!!env.FILES_BUCKET},200,c.h);
if(req.method==="GET"&&u.pathname==="/api/me"){const a=await identity(req,env);return a?out({ok:true,user:{id:a.user.id,email:a.user.email||null}},200,c.h):out({ok:false,error:"Authentication required"},401,c.h)}
if(!["/api/files","/api/files/quota","/api/conversations"].includes(u.pathname)&&!u.pathname.startsWith("/api/files/")&&!u.pathname.startsWith("/api/conversations/"))return out({ok:false,error:"Route not found"},404,c.h);
if(!env.FILES_BUCKET||!env.SUPABASE_PUBLISHABLE_KEY)return out({ok:false,error:"File storage not configured"},503,c.h);
const a=await identity(req,env);if(!a)return out({ok:false,error:"Authentication required"},401,c.h);const uid=a.user.id,token=a.token;
if(u.pathname==="/api/conversations"&&req.method==="GET"){
 const r=await db(env,token,"ai_conversation_objects?select=id,title,language,message_count,size_bytes,created_at,updated_at&order=updated_at.desc&limit=100");
 return r.ok?out({ok:true,conversations:await r.json()},200,c.h):out({ok:false,error:"Conversation list failed"},502,c.h);
}
const chatMatch=u.pathname.match(/^\/api\/conversations\/([0-9a-f-]{36})$/i);
if(chatMatch){
 const id=chatMatch[1];
 if(req.method==="POST"){
  let payload;try{payload=await req.json()}catch{return out({ok:false,error:"Invalid JSON"},400,c.h)}
  if(!Array.isArray(payload.messages)||payload.messages.length>1000)return out({ok:false,error:"Invalid conversation"},400,c.h);
  const messages=payload.messages.map(m=>({role:["user","assistant"].includes(m?.role)?m.role:"assistant",text:String(m?.text||"").slice(0,20000),files:Array.isArray(m?.files)?m.files.map(x=>String(x).slice(0,255)).slice(0,20):[]}));
  const document={id,messages,language:payload.language==="en"?"en":"fr",updatedAt:new Date().toISOString()};
  const body=JSON.stringify(document);
  if(body.length>2*1024*1024)return out({ok:false,error:"Conversation too large"},413,c.h);
  const title=(messages.find(m=>m.role==="user")?.text||"Nouvelle conversation").slice(0,160);
  const key=uid+"/conversations/"+id+".json";
  try{
   await env.FILES_BUCKET.put(key,body,{httpMetadata:{contentType:"application/json"},customMetadata:{owner:uid,type:"conversation"}});
   const r=await db(env,token,"ai_conversation_objects?on_conflict=id",{method:"POST",headers:{Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify({id,user_id:uid,object_key:key,title,language:document.language,message_count:messages.length,size_bytes:new TextEncoder().encode(body).byteLength,updated_at:document.updatedAt})});
   if(!r.ok){await env.FILES_BUCKET.delete(key);return out({ok:false,error:"Conversation index save failed"},502,c.h)}
   return out({ok:true,id,message_count:messages.length},200,c.h);
  }catch{return out({ok:false,error:"Conversation save failed"},502,c.h)}
 }
 const r=await db(env,token,"ai_conversation_objects?select=id,object_key,title,language,message_count,created_at,updated_at&id=eq."+id+"&limit=1");
 if(!r.ok)return out({ok:false,error:"Conversation lookup failed"},502,c.h);
 const rows=await r.json(),record=rows[0];
 if(!record)return out({ok:false,error:"Conversation not found"},404,c.h);
 if(req.method==="GET"){
  const object=await env.FILES_BUCKET.get(record.object_key);
  if(!object)return out({ok:false,error:"Conversation content missing"},404,c.h);
  return new Response(object.body,{headers:{...c.h,"content-type":"application/json; charset=utf-8","cache-control":"private, no-store"}});
 }
 if(req.method==="DELETE"){
  await env.FILES_BUCKET.delete(record.object_key);
  const d=await db(env,token,"ai_conversation_objects?id=eq."+id,{method:"DELETE"});
  return d.ok?out({ok:true,deleted:id},200,c.h):out({ok:false,error:"Conversation delete failed"},502,c.h);
 }
 return out({ok:false,error:"Method not allowed"},405,c.h);
}
if(req.method==="GET"&&u.pathname==="/api/files"){const r=await db(env,token,"user_files?select=id,original_name,extension,content_type,size_bytes,status,created_at,uploaded_at&status=eq.ready&order=created_at.desc");return r.ok?out({ok:true,files:await r.json()},200,c.h):out({ok:false,error:"List failed"},502,c.h)}
if(req.method==="GET"&&u.pathname==="/api/files/quota"){try{const t=await tier(env,token,uid),n=await used(env,token,uid);return out({ok:true,plan:t.name,used_bytes:n,quota_bytes:t.quota,max_file_bytes:t.file,remaining_bytes:Math.max(0,t.quota-n)},200,c.h)}catch(e){return out({ok:false,error:e.message},502,c.h)}}
if(req.method==="POST"&&u.pathname==="/api/files"){const name=cleanName(req.headers.get("x-file-name")),ext=name.toLowerCase().split(".").pop();let ct=(req.headers.get("content-type")||"").split(";")[0].trim().toLowerCase();if(ct==="application/octet-stream"&&TYPES[ext])ct=TYPES[ext][0];let bodyBytes;try{bodyBytes=await req.arrayBuffer()}catch{return out({ok:false,error:"Lecture du fichier impossible"},400,c.h)}const size=Number(req.headers.get("content-length"))||bodyBytes.byteLength;if(!TYPES[ext]||!TYPES[ext].includes(ct))return out({ok:false,error:"Format non accepté. Formats : documents, images, audio et vidéo courants."},415,c.h);if(!Number.isSafeInteger(size)||size<=0||size>PREMIUM_FILE)return out({ok:false,error:"Taille de fichier invalide ou supérieure à 100 Mo"},413,c.h);let t,n;try{t=await tier(env,token,uid);n=await used(env,token,uid)}catch(e){return out({ok:false,error:e.message},502,c.h)}if(size>t.file)return out({ok:false,error:"Limite par fichier dépassée pour l'offre "+t.name},413,c.h);if(n+size>t.quota)return out({ok:false,error:"Quota atteint. Passez à Premium pour augmenter votre espace."},413,c.h);const key=uid+"/"+crypto.randomUUID()+"."+ext;try{await env.FILES_BUCKET.put(key,bodyBytes,{httpMetadata:{contentType:ct},customMetadata:{owner:uid,originalName:name}});const ins=await db(env,token,"user_files",{method:"POST",headers:{Prefer:"return=representation"},body:JSON.stringify({user_id:uid,original_name:name,extension:ext,content_type:ct,size_bytes:size,object_key:key,status:"ready",uploaded_at:new Date().toISOString()})});if(!ins.ok){await env.FILES_BUCKET.delete(key);return out({ok:false,error:"Enregistrement des métadonnées impossible"},502,c.h)}const rows=await ins.json();return out({ok:true,file:rows[0],used_bytes:n+size,quota_bytes:t.quota},201,c.h)}catch(e){try{await env.FILES_BUCKET.delete(key)}catch{}return out({ok:false,error:"Échec de l'envoi"},502,c.h)}}
const parts=u.pathname.split("/"),id=parts.length===4?parts[3]:null;if(!id||!/^[0-9a-f-]{36}$/i.test(id))return out({ok:false,error:"Fichier introuvable"},404,c.h);const q=await db(env,token,"user_files?select=id,original_name,extension,content_type,size_bytes,object_key,status&id=eq."+id+"&limit=1");if(!q.ok)return out({ok:false,error:"Accès fichier impossible"},502,c.h);const rows=await q.json(),f=rows[0];if(!f||f.status!=="ready")return out({ok:false,error:"Fichier introuvable"},404,c.h);
if(req.method==="GET"){const o=await env.FILES_BUCKET.get(f.object_key);if(!o)return out({ok:false,error:"Fichier absent du stockage"},404,c.h);return new Response(o.body,{headers:{...c.h,"content-type":f.content_type,"content-length":String(f.size_bytes),"content-disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(f.original_name),"cache-control":"private, no-store","x-content-type-options":"nosniff"}})}
if(req.method==="DELETE"){await env.FILES_BUCKET.delete(f.object_key);const d=await db(env,token,"user_files?id=eq."+id,{method:"DELETE"});return d.ok?out({ok:true,deleted:id},200,c.h):out({ok:false,error:"Suppression métadonnées impossible"},502,c.h)}
return out({ok:false,error:"Method not allowed"},405,c.h)}};
