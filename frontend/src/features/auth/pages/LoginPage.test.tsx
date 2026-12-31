import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "@/lib/api";
import { authService } from "../services/authService";
import { LoginPage } from "./LoginPage";

vi.mock("../services/authService", () => ({
  authService: {
    login: vi.fn(),
    me: vi.fn(),
    logout: vi.fn(),
    changePassword: vi.fn(),
  },
}));

const mockedAuthService = vi.mocked(authService);

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/admin/dashboard" element={<p>Dashboard reached</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockedAuthService.me.mockResolvedValue(null);
});

describe("LoginPage", () => {
  it("renders the QSM Trading sign-in form without registration links", async () => {
    renderLogin();
    expect(await screen.findByRole("heading", { name: /welcome back/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/admin name/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^password/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /sign up|register/i })).not.toBeInTheDocument();
  });

  it("shows required-field validation", async () => {
    const user = userEvent.setup();
    renderLogin();
    await user.click(await screen.findByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/admin name must be at least 3/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(mockedAuthService.login).not.toHaveBeenCalled();
  });

  it("toggles password visibility", async () => {
    const user = userEvent.setup();
    renderLogin();
    const password = await screen.findByLabelText(/^password/i);
    expect(password).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: /show password/i }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: /hide password/i }));
    expect(password).toHaveAttribute("type", "password");
  });

  it("signs in and redirects to the dashboard", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockResolvedValue({
      id: "admin-1",
      adminName: "QSM Admin One",
      role: "SUPER_ADMIN",
      lastLoginAt: null,
    });
    renderLogin();

    await user.type(await screen.findByLabelText(/admin name/i), "QSM Admin One");
    await user.type(screen.getByLabelText(/^password/i), "Str0ng!PasswordOne");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText("Dashboard reached")).toBeInTheDocument();
    expect(mockedAuthService.login).toHaveBeenCalledWith("QSM Admin One", "Str0ng!PasswordOne");
  });

  it("shows the generic server error on failed login", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockRejectedValue(
      new ApiError(401, "INVALID_CREDENTIALS", "Invalid admin name or password"),
    );
    renderLogin();

    await user.type(await screen.findByLabelText(/admin name/i), "QSM Admin One");
    await user.type(screen.getByLabelText(/^password/i), "Wrong!Password1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid admin name or password");
  });

  it("shows a network error message when the server is unreachable", async () => {
    const user = userEvent.setup();
    mockedAuthService.login.mockRejectedValue(
      new ApiError(0, "NETWORK_ERROR", "Cannot reach the QSM Trading server."),
    );
    renderLogin();

    await user.type(await screen.findByLabelText(/admin name/i), "QSM Admin One");
    await user.type(screen.getByLabelText(/^password/i), "Str0ng!PasswordOne");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/cannot reach/i);
  });

  it("redirects an already authenticated admin away from login", async () => {
    mockedAuthService.me.mockResolvedValue({
      id: "admin-1",
      adminName: "QSM Admin One",
      role: "SUPER_ADMIN",
      lastLoginAt: null,
    });
    renderLogin();
    await waitFor(() => expect(screen.getByText("Dashboard reached")).toBeInTheDocument());
  });
});
