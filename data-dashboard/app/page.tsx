import DashboardClient, { type DashboardData } from "./dashboard-client";
import dashboardData from "@/data/dashboard-data.json";

export default function Home() {
  return <DashboardClient data={dashboardData as DashboardData} />;
}
