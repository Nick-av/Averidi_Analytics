import {createRemoteJWKSet,jwtVerify} from "jose";
import {adminBridgeClaimsSchema} from "../contracts/integration";
import {validateDashboardJwtIssuerConfig,type DashboardJwtIssuerConfig} from "./jwt-issuer-config";
import {allowsDashboardAdminPermission,type DashboardAdminPermission} from "./admin-permissions";

/** Verify website-issued, purpose-bound Dashboard administrator access tokens.
 * Website cookies and customer sessions are never accepted by this verifier.
 */
export function createDashboardAdminBridgeVerifier(input:DashboardJwtIssuerConfig){
 const config=validateDashboardJwtIssuerConfig(input),keys=createRemoteJWKSet(new URL(config.jwksUrl));
 return async(token:string,required:DashboardAdminPermission)=>{
  if(token.length>16384)return null;
  try{
   const {payload}=await jwtVerify(token,keys,{issuer:config.issuer,audience:config.audience,algorithms:["RS256","ES256","PS256"],requiredClaims:["iss","aud","sub","iat","exp","jti"],maxTokenAge:"5m",clockTolerance:"10s"});
   const parsed=adminBridgeClaimsSchema.safeParse(payload);
   if(!parsed.success||!allowsDashboardAdminPermission(parsed.data.dashboard_permissions,required))return null;
   return {issuer:config.issuer,subject:parsed.data.sub,permissions:parsed.data.dashboard_permissions};
  }catch{return null;}
 };
}

/** The admin bridge has its own activation switch; it does not enable the separate customer ecosystem contracts. */
export async function verifyDashboardAdminBridgeToken(token:string,required:DashboardAdminPermission){
 if(process.env.DASHBOARD_ADMIN_BRIDGE_ENABLED!=="true")return null;
 try{return await createDashboardAdminBridgeVerifier({issuer:process.env.DASHBOARD_ADMIN_BRIDGE_ISSUER??"",audience:process.env.DASHBOARD_ADMIN_BRIDGE_AUDIENCE??"",jwksUrl:process.env.DASHBOARD_ADMIN_BRIDGE_JWKS_URL??""})(token,required);}catch{return null;}
}
