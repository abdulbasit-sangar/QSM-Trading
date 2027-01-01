import { api } from "@/lib/api";
import type { Paged, Payment, ProfitLossRow, Purchase, Sale, TradingSummary, Vehicle } from "../types";

type Params = Record<string, string | number | undefined>;
const clean = (params: Params) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ""));
async function get<T>(url: string, params: Params = {}): Promise<T> {
  const response = await api.get<{ data: T }>(url, { params: clean(params) });
  return response.data.data;
}
async function post<T>(url: string, body: unknown): Promise<T> {
  const response = await api.post<{ data: T }>(url, body);
  return response.data.data;
}
async function patch<T>(url: string, body: unknown): Promise<T> {
  const response = await api.patch<{ data: T }>(url, body);
  return response.data.data;
}

export const tradingService = {
  vehicles: (params: Params) => get<Paged<Vehicle>>("/vehicles", params),
  vehicle: (id: string) => get<Vehicle & { purchase: Purchase | null; sale: Sale | null; history: Array<Record<string, unknown>> }>(`/vehicles/${id}`),
  vehicleByVin: (vin: string) => get<Vehicle>(`/vehicles/vin/${encodeURIComponent(vin)}`),
  updateVehicle: (id: string, body: unknown) => patch<Vehicle>(`/vehicles/${id}`, body),
  purchases: (kind: "auction" | "local", params: Params) => get<Paged<Purchase>>(`/${kind}-purchases`, params),
  purchase: (kind: "auction" | "local", id: string) => get<Purchase>(`/${kind}-purchases/${id}`),
  createPurchase: (kind: "auction" | "local", body: unknown) => post<Purchase>(`/${kind}-purchases`, body),
  sales: (kind: "auction" | "local", params: Params) => get<Paged<Sale>>(`/${kind}-sales`, params),
  sale: (kind: "auction" | "local", id: string) => get<Sale>(`/${kind}-sales/${id}`),
  createSale: (kind: "auction" | "local", body: unknown) => post<Sale>(`/${kind}-sales`, body),
  cancelSale: (kind: "auction" | "local", id: string, reason: string) => post<Sale>(`/${kind}-sales/${id}/cancel`, { reason }),
  createPurchasePayment: (body: unknown) => post<Payment>("/purchase-payments", body),
  createSalePayment: (body: unknown) => post<Payment>("/sale-payments", body),
  reversePurchasePayment: (id: string, reason: string) => post<Payment>(`/purchase-payments/${id}/reverse`, { reason }),
  reverseSalePayment: (id: string, reason: string) => post<Payment>(`/sale-payments/${id}/reverse`, { reason }),
  summary: (params: Params = {}) => get<TradingSummary>("/reports/trading-summary", params),
  monthly: () => get<{ months: Array<{ month: string; purchases: number; purchaseCost: number; sales: number; salesRevenue: number; profitLoss: number }> }>("/reports/monthly-trading"),
  profitLoss: (params: Params) => get<Paged<ProfitLossRow> & { totals: Record<string, number>; formula: string }>("/reports/profit-loss", params),
};
