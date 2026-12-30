import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { usePathname } from "next/navigation";
import { ThemeProvider, useTheme } from "../theme-provider";

const mockUsePathname = usePathname as ReturnType<typeof vi.fn>;

function ThemeConsumer() {
  const { preference, resolvedTheme, setPreference } = useTheme();
  return (
    <div>
      <span data-testid="pref">{preference}</span>
      <span data-testid="resolved">{resolvedTheme}</span>
      <button onClick={() => setPreference("dark")}>Set Dark</button>
      <button onClick={() => setPreference("light")}>Set Light</button>
      <button onClick={() => setPreference("system")}>Set System</button>
    </div>
  );
}

describe("ThemeProvider", () => {
  beforeEach(() => {
    mockUsePathname.mockReturnValue("/shop");
    document.cookie = "synarava-theme=; Path=/; Max-Age=0";
  });

  it("provides initial preference to consumers", () => {
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("pref")).toHaveTextContent("light");
  });

  it("provides initial dark preference", () => {
    render(
      <ThemeProvider initialPreference="dark">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("pref")).toHaveTextContent("dark");
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
  });

  it("updates preference on setPreference", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Set Dark" }));
    expect(screen.getByTestId("pref")).toHaveTextContent("dark");
    expect(document.cookie).toContain("synarava-theme=dark");
  });

  it("does not create a preference cookie before the visitor chooses a theme", () => {
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(document.cookie).not.toContain("synarava-theme=");
  });

  it("resolves system preference to light when matchMedia is false", () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockReturnValue({
      matches: false,
      media: "",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    render(
      <ThemeProvider initialPreference="system">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
  });

  it("resolves system preference to dark when matchMedia matches dark", () => {
    (window.matchMedia as ReturnType<typeof vi.fn>).mockReturnValue({
      matches: true,
      media: "",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    render(
      <ThemeProvider initialPreference="system">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("resolved")).toHaveTextContent("dark");
  });

  it("honors the light preference on the home experience", () => {
    mockUsePathname.mockReturnValue("/");
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    expect(screen.getByTestId("resolved")).toHaveTextContent("light");
  });

  it("sets data-theme on documentElement when preference changes", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Set Dark" }));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });

  it("keeps the browser address bar in the chosen theme", async () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.content = "#f5f6f8";
    document.head.append(meta);
    const user = userEvent.setup();
    render(
      <ThemeProvider initialPreference="light">
        <ThemeConsumer />
      </ThemeProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Set Dark" }));
    expect(meta.content).toBe("#0d0d0d");
    meta.remove();
  });

  it("renders children", () => {
    render(
      <ThemeProvider initialPreference="light">
        <p>child content</p>
      </ThemeProvider>,
    );
    expect(screen.getByText("child content")).toBeInTheDocument();
  });
});

describe("useTheme", () => {
  it("throws when used outside ThemeProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    function Bad() {
      useTheme();
      return null;
    }
    expect(() => render(<Bad />)).toThrow("useTheme must be used within ThemeProvider.");
    spy.mockRestore();
  });
});
