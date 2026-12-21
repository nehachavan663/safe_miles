from decimal import ROUND_HALF_UP, Decimal

MONEY_QUANTUM = Decimal("0.01")


def quantize_money(value: Decimal) -> Decimal:
    return value.quantize(MONEY_QUANTUM, rounding=ROUND_HALF_UP)


def calculate_price_per_seat(total_price: Decimal, seats: int) -> Decimal:
    if seats < 1:
        raise ValueError("A ride must offer at least one seat.")
    return quantize_money(total_price / Decimal(seats))


def calculate_total_price(price_per_seat: Decimal, seats: int) -> Decimal:
    if seats < 1:
        raise ValueError("A ride must offer at least one seat.")
    return quantize_money(price_per_seat * Decimal(seats))
