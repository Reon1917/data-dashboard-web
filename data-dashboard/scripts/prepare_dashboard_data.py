from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd


APP_DIR = Path(__file__).resolve().parents[1]
SOURCE_CSV = APP_DIR.parent / "ecomm-dataset-2023-2026.csv"
OUTPUT_JSON = APP_DIR / "data" / "dashboard-data.json"

MONTH_NAMES = {
    1: "Jan",
    2: "Feb",
    3: "Mar",
    4: "Apr",
    5: "May",
    6: "Jun",
    7: "Jul",
    8: "Aug",
    9: "Sep",
    10: "Oct",
    11: "Nov",
    12: "Dec",
}


def money(value: float) -> float:
    return round(float(value), 2)


def read_source() -> pd.DataFrame:
    df = pd.read_csv(SOURCE_CSV, parse_dates=["Order_Date"])
    df = df.rename(
        columns={
            "Order_ID": "orderId",
            "Order_Date": "orderDate",
            "Year": "year",
            "Month": "month",
            "Quarter": "quarter",
            "Product_Name": "productName",
            "Category": "category",
            "Region": "region",
            "Customer_Type": "customerType",
            "Payment_Method": "paymentMethod",
            "Quantity": "quantity",
            "Unit_Price": "unitPrice",
            "Total_Sales": "totalSales",
        }
    )
    df["customerType"] = df["customerType"].replace({"Premimum": "Premium"})
    df["orderDate"] = pd.to_datetime(df["orderDate"])
    df["monthName"] = df["month"].map(MONTH_NAMES)
    df["yearMonth"] = df["orderDate"].dt.to_period("M").astype(str)
    df["quarterLabel"] = "Q" + df["quarter"].astype(str)
    df = df.sort_values(["orderDate", "orderId", "productName"]).reset_index(drop=True)
    return df


def metric_summary(df: pd.DataFrame) -> dict:
    total_sales = df["totalSales"].sum()
    quantity = int(df["quantity"].sum())
    order_count = int(len(df))
    unique_order_count = int(df["orderId"].nunique())
    return {
        "revenue": money(total_sales),
        "quantity": quantity,
        "orderCount": order_count,
        "uniqueOrderCount": unique_order_count,
        "averageOrderValue": money(total_sales / order_count) if order_count else 0,
        "averageUnitPrice": money(df["unitPrice"].mean()) if order_count else 0,
    }


def grouped_metrics(
    df: pd.DataFrame,
    group_cols: list[str],
    sort_by: str = "revenue",
    ascending: bool = False,
) -> list[dict]:
    grouped = (
        df.groupby(group_cols, dropna=False)
        .agg(
            revenue=("totalSales", "sum"),
            quantity=("quantity", "sum"),
            orderCount=("orderId", "size"),
            uniqueOrderCount=("orderId", "nunique"),
            averageUnitPrice=("unitPrice", "mean"),
        )
        .reset_index()
    )
    grouped["averageOrderValue"] = np.where(
        grouped["orderCount"] > 0,
        grouped["revenue"] / grouped["orderCount"],
        0,
    )
    for column in ["revenue", "averageUnitPrice", "averageOrderValue"]:
        grouped[column] = grouped[column].round(2)
    grouped["quantity"] = grouped["quantity"].astype(int)
    grouped["orderCount"] = grouped["orderCount"].astype(int)
    grouped["uniqueOrderCount"] = grouped["uniqueOrderCount"].astype(int)
    return grouped.sort_values(sort_by, ascending=ascending).to_dict(orient="records")


def monthly_trend(df: pd.DataFrame) -> list[dict]:
    trend = grouped_metrics(
        df,
        ["year", "month", "monthName", "yearMonth"],
        sort_by="yearMonth",
        ascending=True,
    )
    return trend


def quarterly_trend(df: pd.DataFrame) -> list[dict]:
    trend = grouped_metrics(
        df,
        ["year", "quarter", "quarterLabel"],
        sort_by="quarter",
        ascending=True,
    )
    return trend


def top_products(df: pd.DataFrame, limit: int = 10) -> list[dict]:
    return grouped_metrics(df, ["productName", "category"], sort_by="revenue")[:limit]


def records(df: pd.DataFrame) -> list[dict]:
    record_df = df[
        [
            "orderId",
            "orderDate",
            "year",
            "month",
            "monthName",
            "quarter",
            "quarterLabel",
            "productName",
            "category",
            "region",
            "customerType",
            "paymentMethod",
            "quantity",
            "unitPrice",
            "totalSales",
        ]
    ].copy()
    record_df["orderDate"] = record_df["orderDate"].dt.strftime("%Y-%m-%d")
    return record_df.to_dict(orient="records")


def year_payload(df: pd.DataFrame, year: int) -> dict:
    year_df = df[df["year"] == year]
    return {
        "year": year,
        "kpis": metric_summary(year_df),
        "monthlyTrend": monthly_trend(year_df),
        "quarterlyTrend": quarterly_trend(year_df),
        "categoryBreakdown": grouped_metrics(year_df, ["category"]),
        "regionBreakdown": grouped_metrics(year_df, ["region"]),
        "paymentMethodBreakdown": grouped_metrics(year_df, ["paymentMethod"]),
        "customerTypeBreakdown": grouped_metrics(year_df, ["customerType"]),
        "topProducts": top_products(year_df),
        "records": records(year_df),
    }


def build_payload(df: pd.DataFrame) -> dict:
    years = [int(year) for year in sorted(df["year"].unique())]
    date_min = df["orderDate"].min().strftime("%Y-%m-%d")
    date_max = df["orderDate"].max().strftime("%Y-%m-%d")
    return {
        "metadata": {
            "source": "../ecomm-dataset-2023-2026.csv",
            "generatedBy": "scripts/prepare_dashboard_data.py",
            "rowCount": int(len(df)),
            "uniqueOrderCount": int(df["orderId"].nunique()),
            "dateRange": {"start": date_min, "end": date_max},
            "availableYears": years,
            "dimensions": {
                "categories": sorted(df["category"].unique().tolist()),
                "regions": sorted(df["region"].unique().tolist()),
                "customerTypes": sorted(df["customerType"].unique().tolist()),
                "paymentMethods": sorted(df["paymentMethod"].unique().tolist()),
                "products": sorted(df["productName"].unique().tolist()),
            },
            "normalizations": {
                "customerType": {"Premimum": "Premium"},
            },
        },
        "overview": {
            "kpis": metric_summary(df),
            "yearlySummary": grouped_metrics(df, ["year"], sort_by="year", ascending=True),
            "monthlyTrend": monthly_trend(df),
            "categoryBreakdown": grouped_metrics(df, ["category"]),
            "regionBreakdown": grouped_metrics(df, ["region"]),
            "paymentMethodBreakdown": grouped_metrics(df, ["paymentMethod"]),
            "customerTypeBreakdown": grouped_metrics(df, ["customerType"]),
            "topProducts": top_products(df),
        },
        "years": {str(year): year_payload(df, year) for year in years},
    }


def main() -> None:
    if not SOURCE_CSV.exists():
        raise FileNotFoundError(f"Source CSV not found: {SOURCE_CSV}")
    df = read_source()
    payload = build_payload(df)
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {OUTPUT_JSON.relative_to(APP_DIR)}")
    print(
        f"Prepared {payload['metadata']['rowCount']} rows across "
        f"{len(payload['metadata']['availableYears'])} years"
    )


if __name__ == "__main__":
    main()
