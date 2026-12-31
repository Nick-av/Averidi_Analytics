type Props={dashboardName:string;href:string};

export default function StudioCompletion({dashboardName,href}:Props){
  return <div className="studio-completion" role="status" aria-live="polite" aria-atomic="true">
    <div className="studio-completion__copy">
      <h2>Your dashboard is ready</h2>
      <p><strong>{dashboardName}</strong> is ready to explore. You can review it here or open the full dashboard.</p>
    </div>
    <a className="studio-button-primary" href={href}>Open dashboard</a>
  </div>;
}
