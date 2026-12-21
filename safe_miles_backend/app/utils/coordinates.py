from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

COORDINATE_QUANTUM = Decimal("0.000001")
ACCURACY_QUANTUM = Decimal("0.01")


def _quantize(value: object | None, quantum: Decimal) -> object | None:
    if value is None:
        return None
    if isinstance(value, Decimal):
        decimal_value = value
    else:
        try:
            decimal_value = Decimal(str(value))
        except (InvalidOperation, TypeError, ValueError):
            return value
    if not decimal_value.is_finite():
        return value
    return decimal_value.quantize(quantum, rounding=ROUND_HALF_UP)


def normalize_coordinate(value: object | None) -> object | None:
    """Round a latitude/longitude to six decimal places (~0.11 m precision)."""
    return _quantize(value, COORDINATE_QUANTUM)


def normalize_accuracy(value: object | None) -> object | None:
    """Round a GPS accuracy value in metres to two decimal places."""
    return _quantize(value, ACCURACY_QUANTUM)
