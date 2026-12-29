# The Other Score Backend

## CORS configuration

The API allows browser requests from `http://localhost:5173` by default. To
allow other frontend origins, set `CORS_ORIGINS` to a comma-separated list of
origins, including their scheme and port when applicable:

```env
CORS_ORIGINS=http://localhost:5173,https://frontend.example.com
```

Only these origins can read API responses from a browser. The API allows GET,
POST, and OPTIONS requests with the `Content-Type` header. Requests without an
Origin header continue to work; credentials and wildcard origins are not
enabled.

## Submit quiz answers

`POST /api/submissions` stores the five answers for one completed quiz.
Send a JSON request with `Content-Type: application/json`:

```json
{
  "answers": {
    "carTripsAroundTheWorld": 50,
    "oneWayFlightsBrusselsToNewYork": 250,
    "hotShowers": 125000,
    "trees": 5000,
    "fullSmartphoneCharges": 80000
  }
}
```

All five answer fields are required. The request may not include additional
fields. Answers must be non-negative JavaScript safe integers; zero is valid.
The server sets `createdAt`.

### Responses

- `201 Created`: `{"data":{"id":"...","answers":{...},"createdAt":"..."}}`
- `400 Bad Request`: `{"error":{"message":"Invalid submission."}}` for malformed
  JSON or missing, unexpected, or invalid fields.
- `413 Payload Too Large`: `{"error":{"message":"Request body exceeds the 10 KB limit."}}`
- `500 Internal Server Error`: `{"error":{"message":"Internal server error."}}`

Error responses do not expose internal error details.

## Get quiz results

`GET /api/submissions/:id/results` returns the participant's submitted values,
the average of each answer across all stored submissions, and the correct
reference values. The participant's own submission is included in each average.
Average values retain their full precision. For example, with a single stored
submission:

```json
{
  "data": {
    "carTripsAroundTheWorld": {
      "submittedValue": 50,
      "averageValue": 50,
      "correctValue": 26
    },
    "oneWayFlightsBrusselsToNewYork": {
      "submittedValue": 250,
      "averageValue": 250,
      "correctValue": 157
    },
    "hotShowers": {
      "submittedValue": 125000,
      "averageValue": 125000,
      "correctValue": 196000
    },
    "trees": {
      "submittedValue": 5000,
      "averageValue": 5000,
      "correctValue": 8180
    },
    "fullSmartphoneCharges": {
      "submittedValue": 80000,
      "averageValue": 80000,
      "correctValue": 14500000
    }
  }
}
```

### Responses

- `200 OK`: `{"data":{"carTripsAroundTheWorld":{"submittedValue":50,"averageValue":50,"correctValue":26},...}}`
- `400 Bad Request`: `{"error":{"message":"Invalid submission ID."}}`
- `404 Not Found`: `{"error":{"message":"Submission not found."}}`
- `500 Internal Server Error`: `{"error":{"message":"Internal server error."}}`

Error responses do not expose internal database details.
