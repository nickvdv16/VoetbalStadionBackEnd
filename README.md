# The Other Score Backend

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
