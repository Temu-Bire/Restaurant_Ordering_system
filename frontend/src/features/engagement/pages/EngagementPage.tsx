import { useEffect, useState } from "react";
export default function EngagementPage() {
  const [data, setData] = useState<any[]>([]);
  useEffect(() => { fetch("/api/promotions").then(r=>r.json()).then(setData).catch(()=>{}); }, []);
  return <div className="p-6"><h1 className="text-xl font-bold">Engagement</h1><pre>{JSON.stringify(data,null,2)}</pre></div>;
}
