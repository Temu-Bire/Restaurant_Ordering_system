import { useEffect, useState } from "react";
export default function KitchenPage() {
  const [data, setData] = useState<any[]>([]);
  useEffect(() => { fetch("/api/tickets").then(r=>r.json()).then(setData).catch(()=>{}); }, []);
  return <div className="p-6"><h1 className="text-xl font-bold">Kitchen</h1><pre>{JSON.stringify(data,null,2)}</pre></div>;
}
