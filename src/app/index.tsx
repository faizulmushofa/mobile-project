import { CustomDialog } from "@/components/custom-dialog";
import { useToast } from "@/components/custom-toast";
import {
  CoffeeBeanIcon,
  TopographicContour,
} from "@/components/topographic-contour";
import { useAuth } from "@/hooks/use-auth";
import { styles } from "@/styles/login.styles";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { ComponentRef, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

export default function LoginScreen() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [showForgotDialog, setShowForgotDialog] = useState(false);
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { login, loading } = useAuth();
  const { showToast } = useToast();

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim());
  const emailError =
    submitted && identifier.trim() === ""
      ? "Email wajib diisi."
      : submitted && !emailValid
        ? "Masukkan alamat email yang terdaftar."
        : "";
  const passwordError =
    submitted && !password ? "Kata sandi wajib diisi." : "";

  const handleLoginSubmit = async () => {
    setSubmitted(true);
    if (!identifier.trim() || !emailValid || !password) {
      return;
    }

    const res = await login(identifier, password);
    if (res.success) {
      showToast("Berhasil masuk. Selamat datang kembali!", "success");
      router.replace("/home");
    } else {
      showToast(
        res.message || "Email atau kata sandi tidak cocok.",
        "error"
      );
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "bottom"]}>
      <StatusBar style="light" />

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.keyboardView}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* Header Gelap (~32% layar) dengan pola kontur topografi organik SVG */}
          <View style={styles.heroHeader}>
            <TopographicContour />

            <View style={styles.heroContent}>
              <View style={styles.coffeeBeanWrap}>
                <CoffeeBeanIcon />
              </View>
              <Text style={styles.brandTitle}>KOPI ANOM</Text>
              <Text style={styles.brandLocation}>
                KOPI ANOM • VERIFIKASI & ROASTERY
              </Text>
            </View>
          </View>

          {/* Sheet Putih Form */}
          <View style={styles.sheet}>
            <View style={styles.sheetTop}>
              <View style={styles.sheetTitleBlock}>
                <Text style={styles.sheetTitle}>
                  Pastikan Asli. Nikmati Segarnya.
                </Text>
                <Text style={styles.sheetSubtitle}>
                  Masuk untuk klaim stempel kemasan asli, pantau pengiriman dari
                  Malang, dan pesan ulang 1 klik.
                </Text>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email atau No. WhatsApp</Text>
                <View
                  style={[
                    styles.inputContainer,
                    emailError ? styles.inputContainerError : null,
                  ]}
                >
                  <MaterialIcons
                    name="mail-outline"
                    size={19}
                    color={emailError ? "#B91C1C" : "#78716C"}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={styles.textInput}
                    placeholder="contoh@email.com / 0812..."
                    placeholderTextColor="#9CA3AF"
                    value={identifier}
                    onChangeText={(text) => setIdentifier(text.trim())}
                    autoCapitalize="none"
                    keyboardType="email-address"
                    autoCorrect={false}
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordInputRef.current?.focus()}
                  />
                </View>
                {emailError !== "" && (
                  <Text style={styles.errorText}>{emailError}</Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.inputLabel}>Kata Sandi</Text>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => setShowForgotDialog(true)}
                  >
                    <Text style={styles.forgotPasswordText}>Lupa sandi?</Text>
                  </TouchableOpacity>
                </View>
                <View
                  style={[
                    styles.inputContainer,
                    passwordError ? styles.inputContainerError : null,
                  ]}
                >
                  <MaterialIcons
                    name="lock-outline"
                    size={19}
                    color={passwordError ? "#B91C1C" : "#78716C"}
                    style={styles.inputIcon}
                  />
                  <TextInput
                    ref={passwordInputRef}
                    style={[styles.textInput, styles.passwordInput]}
                    placeholder="••••••••••"
                    placeholderTextColor="#9CA3AF"
                    value={password}
                    onChangeText={setPassword}
                    autoCapitalize="none"
                    secureTextEntry={!showPassword}
                    returnKeyType="go"
                    onSubmitEditing={() => {
                      if (!loading) {
                        void handleLoginSubmit();
                      }
                    }}
                  />
                  <TouchableOpacity
                    style={styles.eyeButton}
                    onPress={() => setShowPassword(!showPassword)}
                    activeOpacity={0.7}
                  >
                    <MaterialIcons
                      name={showPassword ? "visibility" : "visibility-off"}
                      size={19}
                      color="#78716C"
                    />
                  </TouchableOpacity>
                </View>
                {passwordError !== "" && (
                  <Text style={styles.errorText}>{passwordError}</Text>
                )}
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, loading && { opacity: 0.7 }]}
                activeOpacity={0.85}
                disabled={loading}
                onPress={handleLoginSubmit}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.primaryButtonText}>Masuk ke Akun</Text>
                    <MaterialIcons
                      name="arrow-forward"
                      size={18}
                      color="#FFFFFF"
                    />
                  </>
                )}
              </TouchableOpacity>

              <View style={styles.registerPromptRow}>
                <Text style={styles.footerText}>
                  Belum punya akun?{" "}
                  <Text
                    style={styles.registerLink}
                    onPress={() => router.push("/register")}
                  >
                    Daftar & Mulai Kumpul Stempel
                  </Text>
                </Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <CustomDialog
        visible={showForgotDialog}
        icon="lock-reset"
        title="Lupa Kata Sandi?"
        description="Untuk mereset kata sandi akun Kopi Anom, silakan hubungi admin Roastery Malang agar akunmu segera dibantu dipulihkan."
        confirmLabel="Mengerti"
        onConfirm={() => setShowForgotDialog(false)}
      />
    </SafeAreaView>
  );
}
