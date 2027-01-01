import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PurchaseForm } from "./PurchaseForm";

describe("PurchaseForm", () => {
  it("shows live total acquisition cost as costs are typed", async () => {
    const user = userEvent.setup();
    render(<PurchaseForm kind="auction" onSaved={() => undefined} onCancel={() => undefined} />);
    await user.type(screen.getByLabelText(/Winning Bid Price/), "1000000");
    await user.type(screen.getByLabelText(/Auction Buyer Fee/), "15000");
    await user.type(screen.getByLabelText(/Transportation Cost/), "30000");
    expect(screen.getByLabelText("Total acquisition cost")).toHaveTextContent("¥1,045,000");
  });

  it("local form asks for seller instead of auction house", () => {
    render(<PurchaseForm kind="local" onSaved={() => undefined} onCancel={() => undefined} />);
    expect(screen.getByLabelText(/Seller Name/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Auction House/)).not.toBeInTheDocument();
  });
});
