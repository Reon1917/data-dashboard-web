import dashboardData from "@/data/dashboard-data.json";

export const dynamic = "force-static";

export async function GET() {
  return Response.json({
    metadata: dashboardData.metadata,
    overview: dashboardData.overview,
  });
}
