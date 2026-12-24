FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ libc6-dev openjdk-17-jdk-headless python3 nodejs && rm -rf /var/lib/apt/lists/*
WORKDIR /tmp
USER 65534:65534
