import {
  CoffeeBeanIcon,
  TopographicContour,
} from "@/components/topographic-contour";
import { useAuth } from "@/hooks/use-auth";
import { styles } from "@/styles/login.styles";
import { MaterialIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
  const [emailTouched, setEmailTouched] = useState(false);
  const { login, loading } = useAuth();

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier.trim());
  const emailError =
    identifier.trim() === ""
      ? "Email wajib diisi."
      : !emailValid
        ? "Masukkan alamat email yang terdaftar."
        : "";

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === "web") {
      alert(`${title}\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleLoginSubmit = async () => {
    setEmailTouched(true);
    if (!identifier.trim() || !emailValid) {
      showAlert("Perhatian", emailError);
      return;
    }
    if (!password) {
      showAlert("Perhatian", "Silakan masukkan kata sandi.");
      return;
    }

    const res = await login(identifier, password);
    if (res.success) {
      router.replace("/home");
    } else {
      showAlert(
        "Gagal Masuk",
        res.message || "Email atau kata sandi tidak cocok."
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
                <View style={styles.inputContainer}>
                  <MaterialIcons
                    name="mail-outline"
                    size={19}
                    color="#78716C"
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
                  />
                </View>
                {emailTouched && emailError !== "" && (
                  <Text style={styles.errorText}>{emailError}</Text>
                )}
              </View>

              <View style={styles.inputGroup}>
                <View style={styles.labelRow}>
                  <Text style={styles.inputLabel}>Kata Sandi</Text>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() =>
                      showAlert(
                        "Lupa Kata Sandi",
                        "Silakan hubungi admin Kopi Anom untuk reset kata sandi akun Anda."
                      )
                    }
                  >
                    <Text style={styles.forgotPasswordText}>Lupa sandi?</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.inputContainer}>
                  <MaterialIcons
                    name="lock-outline"
                    size={19}
                    color="#78716C"
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.textInput, styles.passwordInput]}
                    placeholder="••••••••••"
                    placeholderTextColor="#9CA3AF"
                    value={password}
                    onChangeText={setPassword}
                    autoCapitalize="none"
                    secureTextEntry={!showPassword}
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
    </SafeAreaView>
  );
}
