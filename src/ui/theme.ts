export const appTheme = {
  primary: "#D32F2F",
  primarySoft: "#FFF5F5",
  surface: "#FFFFFF",
  background: "#F7F8FA",
  text: "#1F2937",
  muted: "#6B7280",
  border: "#E5E7EB",
  success: "#16A34A",
  warning: "#F59E0B",
};

export function cardStyle() {
  return {
    backgroundColor: appTheme.surface,
    borderRadius: 20,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  };
}
