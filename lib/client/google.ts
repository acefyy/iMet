import { request } from "./request";

export async function openGoogle(mode: "link" | "login") {
  const linking = mode === "link";
  const result = await request<{ url: string }>(linking ? "/api/account/link-google" : "/api/auth/sign-in/social", {
    method: "POST",
    body: JSON.stringify(linking ? {} : {
      provider: "google", callbackURL: "/people", errorCallbackURL: "/login", disableRedirect: true,
    }),
  });
  const target = new URL(result.url);
  if (target.origin !== "https://accounts.google.com" || target.username || target.password) throw new Error("Google sign-in is unavailable. Try again later.");
  window.location.assign(target.href);
}
