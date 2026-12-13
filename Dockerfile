FROM node:24-bookworm-slim AS mobile
WORKDIR /build
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY App.tsx app.json index.ts metro.config.js tsconfig.json ./
COPY src ./src
COPY assets ./assets
COPY scripts/build-railway.cjs ./scripts/
RUN node scripts/build-railway.cjs

FROM golang:1.25-bookworm AS server
WORKDIR /build
COPY backend/go.mod backend/go.sum ./
RUN go mod download
COPY backend/*.go ./
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/mydock .

FROM scratch
COPY --from=server /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=server /out/mydock /mydock
COPY --from=mobile /build/.expo/railway /mobile
ENV MYDOCK_MOBILE_DIR=/mobile APP_ENV=development AUTH_MODE=local TEST_PATIENT_ID=169123 TEST_BRANCH_IDS=2,19 TEST_DOCTOR_ID=436
USER 65532:65532
EXPOSE 8080
ENTRYPOINT ["/mydock"]
