import { Platform, StyleSheet } from "react-native";

export const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#1E1916",
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: "#FFFFFF",
  },
  heroHeader: {
    backgroundColor: "#1E1916",
    minHeight: 255,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 48,
    justifyContent: "flex-end",
    overflow: "hidden",
    position: "relative",
  },
  heroContent: {
    zIndex: 1,
  },
  coffeeBeanWrap: {
    marginBottom: 14,
  },
  brandTitle: {
    fontSize: 30,
    fontWeight: "800",
    color: "#FFFFFF",
    letterSpacing: 1.8,
  },
  brandLocation: {
    marginTop: 8,
    fontSize: 11,
    fontWeight: "600",
    color: "rgba(255, 255, 255, 0.65)",
    letterSpacing: 1.5,
    fontFamily: Platform.select({
      ios: "Menlo",
      android: "monospace",
      default: "monospace",
    }),
  },
  sheet: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    marginTop: -24,
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 28,
  },
  sheetTop: {
    gap: 18,
  },
  sheetTitleBlock: {
    gap: 6,
    marginBottom: 4,
  },
  sheetTitle: {
    fontSize: 23,
    fontWeight: "800",
    color: "#1E1916",
    letterSpacing: -0.4,
  },
  sheetSubtitle: {
    fontSize: 13.5,
    color: "#6B7280",
    lineHeight: 20,
  },
  inputGroup: {
    gap: 7,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E1916",
  },
  forgotPasswordText: {
    fontSize: 12.5,
    fontWeight: "700",
    color: "#1F6E43",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F7F6F3",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2DDD5",
    paddingHorizontal: 14,
    height: 50,
  },
  inputContainerError: {
    borderColor: "#DC2626",
    backgroundColor: "#FEF2F2",
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: "#1E1916",
    height: "100%",
  },
  passwordInput: {
    paddingRight: 8,
  },
  eyeButton: {
    padding: 6,
  },
  errorText: {
    fontSize: 12,
    color: "#B91C1C",
    fontWeight: "500",
  },
  primaryButton: {
    height: 52,
    backgroundColor: "#1E1916",
    borderRadius: 999,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  registerPromptRow: {
    alignItems: "center",
    marginTop: 2,
  },
  footerText: {
    fontSize: 13,
    color: "#6B7280",
  },
  registerLink: {
    fontSize: 13,
    fontWeight: "700",
    color: "#1E1916",
  },
});
