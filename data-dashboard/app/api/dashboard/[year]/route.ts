import dashboardData from "@/data/dashboard-data.json";

export const dynamic = "force-static";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ year: string }> },
) {
  const { year } = await params;
  const payload = dashboardData.years[year as keyof typeof dashboardData.years];

  if (!payload) {
    return Response.json(
      {
        error: "Year not found",
        availableYears: dashboardData.metadata.availableYears,
      },
      { status: 404 },
    );
  }

  return Response.json(payload);
}
