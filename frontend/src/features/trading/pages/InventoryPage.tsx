import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { ApiError } from "@/lib/api";
import { formatJpy } from "../calculations";
import { DataTable, EmptyState, LoadingState, Modal, Pagination, VehicleStatusBadge } from "../components/shared";
import { tradingService } from "../services/tradingService";

export function InventoryPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["vehicles", search, status, source, page],
    queryFn: () => tradingService.vehicles({ search, status, purchaseSource: source, page, limit: 20 }),
  });
  const detail = useQuery({
    queryKey: ["vehicle-detail", detailId],
    queryFn: () => tradingService.vehicle(detailId as string),
    enabled: Boolean(detailId),
  });

  async function setVehicleStatus(id: string, next: string) {
    try {
      await tradingService.updateVehicle(id, { status: next });
      toast.success(`Vehicle marked ${next.replace("_", " ")}.`);
      void queryClient.invalidateQueries();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not update vehicle.");
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-forest">Vehicle Inventory</h2>
        <p className="text-sm text-secondary">Central vehicle registry. Every VIN is unique across QSM Trading.</p>
      </div>
      <Card><CardContent className="pt-6">
        <div className="mb-4 flex flex-wrap gap-3">
          <Input className="max-w-sm" placeholder="Search VIN, ID, make, model…" value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Search inventory" />
          <Select className="max-w-[190px]" value={status} aria-label="Status filter"
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All statuses</option>
            <option value="IN_STOCK">In Stock</option>
            <option value="RESERVED">Reserved</option>
            <option value="SOLD">Sold</option>
            <option value="PURCHASED">Purchased</option>
            <option value="CANCELLED">Cancelled</option>
          </Select>
          <Select className="max-w-[210px]" value={source} aria-label="Purchase source filter"
            onChange={(e) => { setSource(e.target.value); setPage(1); }}>
            <option value="">All purchase sources</option>
            <option value="AUCTION">Auction Purchase</option>
            <option value="LOCAL_MARKET">Local Purchase</option>
          </Select>
        </div>
        {list.isLoading ? <LoadingState /> : list.isError ? <EmptyState message="Could not load inventory." />
          : (list.data?.items.length ?? 0) === 0 ? <EmptyState message="No vehicles match. Record a purchase to add stock." /> : (
          <>
            <DataTable headers={["Vehicle ID", "Vehicle", "VIN", "Source", "Location", "Mileage", "Status", "Actions"]}>
              {list.data!.items.map((vehicle) => (
                <tr key={vehicle.id} className="border-b border-line/60 hover:bg-pale/60">
                  <td className="px-3 py-3 font-semibold text-forest">{vehicle.internalId}</td>
                  <td className="px-3 py-3 font-medium text-ink">{vehicle.make} {vehicle.model} {vehicle.year}</td>
                  <td className="px-3 py-3 text-secondary">{vehicle.vin}</td>
                  <td className="px-3 py-3">{vehicle.purchaseSource === "AUCTION" ? "Auction" : "Local Market"}</td>
                  <td className="px-3 py-3">{vehicle.currentLocation.replaceAll("_", " ")}</td>
                  <td className="px-3 py-3">{vehicle.mileageKm === null ? "—" : `${vehicle.mileageKm.toLocaleString()} km`}</td>
                  <td className="px-3 py-3"><VehicleStatusBadge status={vehicle.status} /></td>
                  <td className="px-3 py-3">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setDetailId(vehicle.id)}>Details</Button>
                      {vehicle.status === "IN_STOCK" && (
                        <Button variant="ghost" size="sm" onClick={() => void setVehicleStatus(vehicle.id, "RESERVED")}>Reserve</Button>
                      )}
                      {vehicle.status === "RESERVED" && (
                        <Button variant="ghost" size="sm" onClick={() => void setVehicleStatus(vehicle.id, "IN_STOCK")}>Release</Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </DataTable>
            <Pagination page={list.data!.pagination.page} totalPages={list.data!.pagination.totalPages}
              total={list.data!.pagination.total} onPage={setPage} />
          </>
        )}
      </CardContent></Card>

      {detailId && detail.data && (
        <Modal wide title={`${detail.data.internalId} · ${detail.data.make} ${detail.data.model} ${detail.data.year}`} onClose={() => setDetailId(null)}>
          <div className="space-y-5">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-secondary">VIN</dt><dd className="font-medium">{detail.data.vin}</dd></div>
              <div><dt className="text-secondary">Status</dt><dd><VehicleStatusBadge status={detail.data.status} /></dd></div>
              <div><dt className="text-secondary">Purchase Source</dt><dd className="font-medium">{detail.data.purchaseSource === "AUCTION" ? "Auction" : "Local Market"}</dd></div>
              <div><dt className="text-secondary">Total Acquisition Cost</dt><dd className="font-bold text-forest">{detail.data.purchase ? formatJpy(detail.data.purchase.totalAcquisitionCost) : "—"}</dd></div>
              <div><dt className="text-secondary">Location</dt><dd className="font-medium">{detail.data.currentLocation.replaceAll("_", " ")}{detail.data.locationDescription ? ` · ${detail.data.locationDescription}` : ""}</dd></div>
              <div><dt className="text-secondary">Color / Fuel / Transmission</dt><dd className="font-medium">{[detail.data.exteriorColor, detail.data.fuelType, detail.data.transmission].filter(Boolean).join(" · ") || "—"}</dd></div>
            </dl>
            <div>
              <h4 className="mb-2 text-sm font-semibold text-forest">Vehicle History</h4>
              {detail.data.history.length === 0 ? <EmptyState message="No history yet." /> : (
                <ul className="divide-y divide-line">
                  {detail.data.history.map((entry, index) => (
                    <li key={index} className="py-2.5 text-sm">
                      <span className="font-medium text-ink">{String(entry.event).replaceAll("_", " ")}</span>
                      <span className="text-secondary"> · {new Date(String(entry.createdAt)).toLocaleString()}</span>
                      <p className="text-secondary">{String(entry.description ?? "")}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
