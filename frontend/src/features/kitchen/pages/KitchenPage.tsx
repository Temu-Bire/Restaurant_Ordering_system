import { useEffect, useState } from "react";
import { listTickets, listStations } from "../api/kitchenApi";

export default function KitchenPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [stations, setStations] = useState<any[]>([]);
  useEffect(() => {
    listTickets().then(setTickets).catch(() => {});
    listStations().then(setStations).catch(() => {});
  }, []);
  return (
    <div className="p-6 space-y-4">
      <h1 className="text-xl font-bold">Kitchen</h1>
      <h2 className="font-semibold">Stations</h2>
      <ul>{stations.map((s) => <li key={s.id}>{s.name}</li>)}</ul>
      <h2 className="font-semibold">Tickets</h2>
      <ul>{tickets.map((t) => <li key={t.id}>{t.id} - {t.status}</li>)}</ul>
    </div>
  );
}
