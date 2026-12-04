import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // 开发模式下允许本机回环地址访问 dev 资源，避免用 127.0.0.1 打开时页面不水合
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  // 演示时不显示左下角的开发指示器
  devIndicators: false,
};

export default nextConfig;
