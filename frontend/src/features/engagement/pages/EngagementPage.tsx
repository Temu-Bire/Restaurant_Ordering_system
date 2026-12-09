import { useEffect, useState } from "react";
import { listPromotions, listLoyalty } from "../api/engagementApi";

export default function EngagementPage() {
  const [promotions, setPromotions] = useState<any[]>([]);
  const [loyalty, setLoyalty] = useState<any>(null);
  useEffect(() => {
    listPromotions().then(setPromotions).catch(() => {});
    listLoyalty().then(setLoyalty).catch(() => {});
  }, []);
  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-bold">Engagement</h1>
      <h2 className="font-semibold">Promotions</h2>
      <ul>{promotions.map((p) => <li key={p.id}>{p.title ?? p.id}</li>)}</ul>
      <h2 className="font-semibold">Loyalty</h2>
      <pre>{JSON.stringify(loyalty, null, 2)}</pre>
    </div>
  );
}
