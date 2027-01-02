import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const money = value => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value / 100);

export default function DashboardMonthlyChart({ data, creditLabel, debitLabel, ariaLabel }) {
  return <div className="cd-chart" role="img" aria-label={ariaLabel}><ResponsiveContainer width="100%" height="100%"><BarChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--cd-grid)"/><XAxis dataKey="period" tick={{fontSize:12,fill:"var(--cd-muted)"}} axisLine={false} tickLine={false}/><YAxis width={52} tick={{fontSize:11,fill:"var(--cd-muted)"}} axisLine={false} tickLine={false} tickFormatter={v=>new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1}).format(v/100)}/><Tooltip formatter={value=>money(value)}/><Bar dataKey="credits" name={creditLabel} fill="#0d9488" radius={[5,5,0,0]}/><Bar dataKey="debits" name={debitLabel} fill="#2563eb" radius={[5,5,0,0]}/></BarChart></ResponsiveContainer></div>;
}
