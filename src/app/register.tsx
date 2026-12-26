import { useToast } from "@/components/custom-toast";
import { TopographicContour } from "@/components/topographic-contour";
import { useAuth } from "@/hooks/use-auth";
import { styles } from "@/styles/register.styles";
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

export default function RegisterScreen() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const emailInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const phoneInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { register, loading } = useAuth();
  const { showToast } = useToast();

  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const waDigits = waPhone.replace(/\D/g, "");
  const fullNameError =
    (submitted && !fullName.trim() ? "Nama lengkap wajib diisi." : "") ||
    serverErrors.name ||
    "";
  const emailError =
    (submitted && !email.trim()
      ? "Email wajib diisi."
      : submitted && !emailValid
        ? "Format email tidak valid."
        : "") ||
    serverErrors.email ||
    "";
  const waPhoneError =
    (submitted && !waPhone.trim()
      ? "Nomor WhatsApp wajib diisi."
      : submitted && waDigits.length < 9
        ? "Format nomor WhatsApp tidak valid."
        : "") ||
    serverErrors.phone ||
    "";
  const passwordError =
    (submitted && (!password || password.length < 6)
      ? "Kata sandi minimal 6 karakter."
      : "") ||
    serverErrors.password ||
    "";

  const clearServerError = (field: string) => {
    setServerErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleRegisterSubmit = async () => {
    setSubmitted(true);
    setServerErrors({});
    if (
      !fullName.trim() ||
      !email.trim() ||
      !emailValid ||
      !waPhone.trim() ||
      waDigits.length < 9 ||
      password.length < 6
    ) {
      return;
    }

    const res = await register(fullName, email, password, {
      phone: waPhone,
    });

    if (res.success) {
      showToast(
        "Akun berhasil dibuat! Silakan masuk dengan akun Anda.",
        "success"
      );
      router.replace("/");
    } else {
      if (res.fieldErrors) {
        setServerErrors(res.fieldErrors);
      }
      showToast(
        res.message || "Terjadi kesalahan saat pendaftaran.",
        "error"
      );
    }
  };

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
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
          {/* Header Gelap Ringkas (~20% layar) */}
          <View style={styles.heroHeader}>
            <TopographicContour />

            <TouchableOpacity
              style={styles.backButton}
              onPress={handleBack}
              activeOpacity={0.75}
              accessibilityLabel="Kembali ke halaman masuk"
            >
              <MaterialIcons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <View style={styles.headerTextBlock}>
              <Text style={styles.pageTitle}>
                Daftar & Racik Rasamu. Lacak Asalnya.
              </Text>
              <Text style={styles.pageSubtitle}>
                Simpan racikan pribadimu dan kumpulkan 5 stempel kemasan asli untuk gratis 200g.
              </Text>
            </View>
          </View>

          {/* Sheet Putih Form (4 Kolom Esensial) */}
          <View style={styles.sheet}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nama Lengkap</Text>
              <View
                style={[
                  styles.inputContainer,
                  fullNameError ? styles.inputContainerError : null,
                ]}
              >
                <MaterialIcons
                  name="person-outline"
                  size={19}
                  color={fullNameError ? "#B91C1C" : "#78716C"}
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Contoh: Raka Pratama"
                  placeholderTextColor="#9CA3AF"
                  value={fullName}
                  onChangeText={(text) => {
                    clearServerError("name");
                    setFullName(text);
                  }}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => emailInputRef.current?.focus()}
                />
              </View>
              {fullNameError !== "" && (
                <Text style={styles.errorText}>{fullNameError}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email</Text>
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
                  ref={emailInputRef}
                  style={styles.textInput}
                  placeholder="raka@gmail.com"
                  placeholderTextColor="#9CA3AF"
                  value={email}
                  onChangeText={(text) => {
                    clearServerError("email");
                    setEmail(text.trim());
                  }}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => phoneInputRef.current?.focus()}
                />
              </View>
              {emailError !== "" && (
                <Text style={styles.errorText}>{emailError}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nomor WhatsApp</Text>
              <View
                style={[
                  styles.inputContainer,
                  waPhoneError ? styles.inputContainerError : null,
                ]}
              >
                <MaterialIcons
                  name="call"
                  size={19}
                  color={waPhoneError ? "#B91C1C" : "#78716C"}
                  style={styles.inputIcon}
                />
                <TextInput
                  ref={phoneInputRef}
                  style={styles.textInput}
                  placeholder="0812-3456-7890"
                  placeholderTextColor="#9CA3AF"
                  value={waPhone}
                  onChangeText={(text) => {
                    clearServerError("phone");
                    setWaPhone(text);
                  }}
                  keyboardType="phone-pad"
                  returnKeyType="next"
                  submitBehavior="submit"
                  onSubmitEditing={() => passwordInputRef.current?.focus()}
                />
              </View>
              {waPhoneError !== "" && (
                <Text style={styles.errorText}>{waPhoneError}</Text>
              )}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Buat Kata Sandi</Text>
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
                  placeholder="Minimal 6 karakter"
                  placeholderTextColor="#9CA3AF"
                  value={password}
                  onChangeText={(text) => {
                    clearServerError("password");
                    setPassword(text);
                  }}
                  autoCapitalize="none"
                  secureTextEntry={!showPassword}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (!loading) {
                      void handleRegisterSubmit();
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
              onPress={handleRegisterSubmit}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.primaryButtonText}>
                    Daftar & Aktifkan Akun
                  </Text>
                  <MaterialIcons
                    name="arrow-forward"
                    size={18}
                    color="#FFFFFF"
                  />
                </>
              )}
            </TouchableOpacity>

            <View style={styles.footerSection}>
              <Text style={styles.footerText}>
                Sudah terdaftar?{" "}
                <Text
                  style={styles.loginLink}
                  onPress={() => router.replace("/")}
                >
                  Masuk di sini
                </Text>
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
