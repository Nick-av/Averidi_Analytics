type Props={dashboardName:string;href:string};

export default function StudioCompletion({dashboardName,href}:Props){
  return <section className="studio-completion" aria-labelledby="studio-completion-title">
    <div className="studio-completion__copy" role="status" aria-live="polite" aria-atomic="true">
      <h2 id="studio-completion-title">Your dashboard is ready</h2>
      <p><strong>{dashboardName}</strong> is ready to explore. You can review it here or open the full dashboard.</p>
    </div>
    <a className="studio-button-primary" href={href}>Open dashboard</a>
  </section>;
}
