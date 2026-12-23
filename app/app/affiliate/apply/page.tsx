import type { Metadata } from "next";
import { db } from "@/lib/db/prisma";
import { getAffiliateRegistrationSession, getAffiliateSession } from "@/lib/affiliate/auth";
import { redirect } from "next/navigation";
import AffiliateApplicationForm from "./AffiliateApplicationForm";
import AffiliateRegistrationStart from "./AffiliateRegistrationStart";
export const metadata:Metadata={title:"Apply to the Affiliate Program",description:"Apply to become an Averidi affiliate partner.",robots:{index:false,follow:false}};
export const dynamic="force-dynamic";
export default async function AffiliateApplicationPage(){
 if (await getAffiliateSession()) redirect("/affiliate/dashboard");
 const registration=await getAffiliateRegistrationSession();if(!registration)return <AffiliateRegistrationStart/>;
 const settings=await db.affiliateProgramSettings.findUnique({where:{id:"default"},select:{termsVersion:true}});
 return <AffiliateApplicationForm email={registration.email} termsVersion={settings?.termsVersion||"2"}/>;
}