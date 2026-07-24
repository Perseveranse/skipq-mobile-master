import { Platform } from "react-native";

const nativeApiUrl = "http://172.20.10.2:5000";

export const API_URL =
  process.env.EXPO_PUBLIC_API_URL ??
  (Platform.OS === "web" ? "http://localhost:5000" : nativeApiUrl);

