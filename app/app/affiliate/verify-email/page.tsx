import type {Metadata} from "next";
import AffiliateEmailVerificationForm from "./AffiliateEmailVerificationForm";
export const metadata:Metadata={title:"Verify Affiliate Email",robots:{index:false,follow:false}};
export default async function AffiliateVerifyEmailPage({searchParams}:{searchParams:Promise<{token?:string;existing?:string}>}){
 const params=await searchParams;return <AffiliateEmailVerificationForm token={typeof params.token==="string"?params.token:""} existingAccount={params.existing==="1"}/>;
}