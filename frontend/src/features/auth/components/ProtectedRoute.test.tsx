import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { authService } from "../services/authService";
import { ProtectedRoute } from "./ProtectedRoute";

vi.mock("../services/authService", () => ({
  authService: {
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function renderProtected() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/admin/dashboard"]}>
        <Routes>
          <Route path="/login" element={<p>Login page</p>} />
          <Route element={<ProtectedRoute />}>
            <Route path="/admin/dashboard" element={<p>Protected dashboard</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ProtectedRoute", () => {
  it("redirects unauthenticated visitors to login", async () => {
    mockedAuthService.me.mockResolvedValue(null);
    renderProtected();
    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("Protected dashboard")).not.toBeInTheDocument();
  });

  it("renders protected content for an authenticated admin", async () => {
    mockedAuthService.me.mockResolvedValue({
      id: "admin-1",
      adminName: "QSM Admin One",
      role: "SUPER_ADMIN",
      lastLoginAt: null,
    });
    renderProtected();
    expect(await screen.findByText("Protected dashboard")).toBeInTheDocument();
  });

  it("shows a retry state when the session cannot be verified", async () => {
    mockedAuthService.me.mockRejectedValue(new Error("network down"));
    renderProtected();
    expect(await screen.findByRole("heading", { name: /cannot reach/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /try again/i })).toBeInTheDocument();
  });
});
