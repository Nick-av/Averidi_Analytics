import { Suspense } from "react";
import ServiceFinderClient from "./ServiceFinderClient";

export default function Start(){
 return <main className="page-shell finder-page">
  <section className="finder-page-hero">
   <p className="eyebrow">SERVICE FINDER</p>
   <h1>Find the services your project needs.</h1>
   <p>Tell us what you want to achieve. We’ll suggest specific services and explain why each fits.</p>
  </section>
  <Suspense fallback={<p>Loading service finder…</p>}>
   <ServiceFinderClient/>
  </Suspense>
 </main>;
}
