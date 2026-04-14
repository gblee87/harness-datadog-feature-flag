# ── Stage 1: Build ────────────────────────────────────────────────────
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn dependency:go-offline -B
COPY src ./src
RUN mvn package -DskipTests -B

# ── Stage 2: Runtime ──────────────────────────────────────────────────
FROM eclipse-temurin:17-jre
WORKDIR /app

# Download Datadog Java Agent
ADD https://dtdg.co/latest-java-tracer /app/dd-java-agent.jar

COPY --from=build /app/target/*.jar /app/app.jar

EXPOSE 8080

ENTRYPOINT ["java", \
    "-javaagent:/app/dd-java-agent.jar", \
    "-Ddd.profiling.enabled=true", \
    "-Ddd.logs.injection=true", \
    "-Ddd.trace.sample.rate=1", \
    "-jar", "/app/app.jar"]
