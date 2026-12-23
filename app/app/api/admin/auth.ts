import{verifyAdminSession}from"@/lib/admin-session";

function validAdminApiToken(value:string|undefined){
 if(!value)return false;
 return process.env.NODE_ENV!=="production"||value.length>=32;
}

export function isAdmin(req:Request){
 const configured=process.env.ADMIN_API_TOKEN;
 const header=req.headers.get("authorization")??"";
 if(validAdminApiToken(configured)&&header.startsWith("Bearer ")&&header.slice(7)===configured)return true;
 const cookie=req.headers.get("cookie")??"";
 const match=cookie.match(/(?:^|;\s*)sbr_admin=([^;]+)/);
 return !!match&&verifyAdminSession(decodeURIComponent(match[1]));
}
