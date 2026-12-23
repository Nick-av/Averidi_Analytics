import { getSessionUser } from "@/lib/auth";
import SupportForm from "@/components/support/SupportForm";
export default async function Support(){const user=await getSessionUser();return <SupportForm account={user?{name:user.name,email:user.email}:null}/>;}
