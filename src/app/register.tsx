import { TopographicContour } from "@/components/topographic-contour";
import { useAuth } from "@/hooks/use-auth";
import { styles } from "@/styles/register.styles";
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

export default function RegisterScreen() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [waPhone, setWaPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { register, loading } = useAuth();

  const showAlert = (title: string, message: string) => {
    if (Platform.OS === "web") {
      alert(`${title}\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  const handleRegisterSubmit = async () => {
    if (!fullName.trim()) {
      showAlert("Perhatian", "Nama lengkap wajib diisi.");
      return;
    }
    if (!email.trim()) {
      showAlert("Perhatian", "Email wajib diisi.");
      return;
    }
    if (!email.includes("@") || !email.includes(".")) {
      showAlert("Perhatian", "Format email tidak valid.");
      return;
    }
    if (!password || password.length < 6) {
      showAlert("Perhatian", "Kata sandi minimal 6 karakter.");
      return;
    }

    const res = await register(fullName, email, password, {
      phone: waPhone,
    });

    if (res.success) {
      if (Platform.OS === "web") {
        alert(
          `Pendaftaran Berhasil!\nAkun ${fullName.trim()} (${email.trim()}) berhasil didaftarkan. Silakan masuk dengan akun Anda.`
        );
        router.replace("/");
      } else {
        Alert.alert(
          "Pendaftaran Berhasil",
          `Akun ${fullName.trim()} (${email.trim()}) berhasil didaftarkan! Silakan masuk dengan akun Anda.`,
          [
            {
              text: "Masuk Sekarang",
              onPress: () => router.replace("/"),
            },
          ]
        );
      }
    } else {
      showAlert(
        "Gagal Mendaftar",
        res.message || "Terjadi kesalahan saat pendaftaran."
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
                Daftar & Klaim Stempel Pertamamu
              </Text>
              <Text style={styles.pageSubtitle}>
                Kumpulkan 5 stempel dari bungkus asli Kopi Anom untuk gratis
                200g, plus info prioritas saat batch terbatas rilis.
              </Text>
            </View>
          </View>

          {/* Sheet Putih Form (4 Kolom Esensial) */}
          <View style={styles.sheet}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nama Lengkap</Text>
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="person-outline"
                  size={19}
                  color="#78716C"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="Contoh: Raka Pratama"
                  placeholderTextColor="#9CA3AF"
                  value={fullName}
                  onChangeText={setFullName}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Email</Text>
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="mail-outline"
                  size={19}
                  color="#78716C"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="raka@gmail.com"
                  placeholderTextColor="#9CA3AF"
                  value={email}
                  onChangeText={(text) => setEmail(text.trim())}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Nomor WhatsApp</Text>
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="call"
                  size={19}
                  color="#78716C"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={styles.textInput}
                  placeholder="0812-3456-7890"
                  placeholderTextColor="#9CA3AF"
                  value={waPhone}
                  onChangeText={setWaPhone}
                  keyboardType="phone-pad"
                />
              </View>
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Buat Kata Sandi</Text>
              <View style={styles.inputContainer}>
                <MaterialIcons
                  name="lock-outline"
                  size={19}
                  color="#78716C"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.textInput, styles.passwordInput]}
                  placeholder="Minimal 6 karakter"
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
