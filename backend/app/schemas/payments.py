from app.schemas.common import ApiModel, MoneyOut


class PaymentStartOut(ApiModel):
    order_number: str
    amount: MoneyOut
    # Passed to Cashfree's checkout SDK. It's short-lived; a new one is issued on every attempt.
    payment_session_id: str
    # "sandbox" or "production": the SDK must be opened in the same mode.
    environment: str
