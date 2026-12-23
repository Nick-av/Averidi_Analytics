import { resolveServiceSelections,type RequestedServiceSelection } from "./selections";
export function parseOrderPreselection(raw:string|string[]|undefined):{selections:RequestedServiceSelection[];error:string}{
 if(raw===undefined)return {selections:[],error:""};
 try{
  if(typeof raw!=="string"||raw.length>4096)throw Error();
  const value:unknown=JSON.parse(raw);
  if(!Array.isArray(value)||!value.length||value.length>8)throw Error();
  const selections=value.map((item:unknown)=>{
   if(!item||typeof item!=="object"||Array.isArray(item))throw Error();
   const entry=item as Record<string,unknown>;
   if(typeof entry.serviceSlug!=="string"||(entry.serviceOption!==undefined&&typeof entry.serviceOption!=="string"))throw Error();
   return {serviceSlug:entry.serviceSlug,...(typeof entry.serviceOption==="string"?{serviceOption:entry.serviceOption}:{})};
  });
  return {selections:resolveServiceSelections(selections).map(s=>({serviceSlug:s.serviceSlug,...(s.serviceOption?{serviceOption:s.serviceOption}:{})})),error:""};
 }catch{return {selections:[],error:"The linked service selections could not be loaded. Please select the services you need below."};}
}
