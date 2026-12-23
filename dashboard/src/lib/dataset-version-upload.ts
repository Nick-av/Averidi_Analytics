import {refreshDashboardSession} from './dashboard-authenticated-fetch';

type UploadBody={error?:string;message?:string;worksheets?:string[];version?:{id?:string};[key:string]:unknown};
type UploadResponse={ok:boolean;status:number;json:()=>Promise<UploadBody>};

export async function uploadDatasetVersion(options:{
 url:string;
 form:FormData;
 headers?:Record<string,string>;
 timeoutMs?:number;
 onProgress?:(percent:number)=>void;
 networkError:string;
 timeoutError?:string;
 abortError:string;
 invalidResponseError?:string;
}):Promise<UploadResponse>{
 return new Promise((resolve,reject)=>{
  const xhr=new XMLHttpRequest();
  xhr.open('POST',options.url);
  xhr.withCredentials=true;
  if(options.timeoutMs)xhr.timeout=options.timeoutMs;
  for(const [name,value] of Object.entries(options.headers??{}))xhr.setRequestHeader(name,value);
  xhr.upload.onprogress=event=>{
   if(event.lengthComputable)options.onProgress?.(Math.min(100,Math.round(100*event.loaded/event.total)));
  };
  xhr.onerror=()=>reject(new Error(options.networkError));
  xhr.onabort=()=>reject(new Error(options.abortError));
  xhr.ontimeout=()=>reject(new Error(options.timeoutError??options.networkError));
  xhr.onload=async()=>{
   let body:UploadBody;
   try{body=JSON.parse(xhr.responseText) as UploadBody;}
   catch{body={error:'INVALID_RESPONSE',message:options.invalidResponseError};}
   if(xhr.status===401)await refreshDashboardSession();
   resolve({ok:xhr.status>=200&&xhr.status<300,status:xhr.status,json:async()=>body});
  };
  xhr.send(options.form);
 });
}
