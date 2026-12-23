export type AcquisitionAttribution={
  sourceGroup:string;
  landingPath:string;
  utmSource:string|null;
  utmMedium:string|null;
  utmCampaign:string|null;
};

export const ATTRIBUTION_COOKIE="averidi_attribution";

export function sanitizeAttribution(value:unknown,path:string):AcquisitionAttribution{
 const data=(value&&typeof value==="object"?value:{}) as Record<string,unknown>;
 const text=(key:string,max=120)=>typeof data[key]==="string"?String(data[key]).slice(0,max):null;
 return{
  sourceGroup:text("sourceGroup")||"direct",
  landingPath:path.slice(0,500)||"/",
  utmSource:text("utmSource"),
  utmMedium:text("utmMedium"),
  utmCampaign:text("utmCampaign"),
 };
}

export function encodeAttribution(value:AcquisitionAttribution){
 return Buffer.from(JSON.stringify(value),"utf8").toString("base64url");
}

export function attributionFromRequest(req:Request):AcquisitionAttribution|null{
 const cookie=req.headers.get("cookie")||"";
 const raw=cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(ATTRIBUTION_COOKIE+"="))?.slice(ATTRIBUTION_COOKIE.length+1);
 if(!raw)return null;
 try{
  const parsed=JSON.parse(Buffer.from(decodeURIComponent(raw),"base64url").toString("utf8")) as AcquisitionAttribution;
  if(!parsed||typeof parsed.sourceGroup!=="string"||typeof parsed.landingPath!=="string")return null;
  return parsed;
 }catch{return null}
}
