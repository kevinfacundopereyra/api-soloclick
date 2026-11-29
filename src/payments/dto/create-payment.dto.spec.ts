import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreatePaymentDto } from './create-payment.dto';

describe('CreatePaymentDto', () => {
  const validPayment = {
    appointmentId: '507f1f77bcf86cd799439011',
    amount: 100,
  };

  it('does not reject a missing or invalid serviceDate', async () => {
    const missingDate = plainToInstance(CreatePaymentDto, validPayment);
    const invalidDate = plainToInstance(CreatePaymentDto, {
      ...validPayment,
      serviceDate: 'not-a-date',
    });

    expect(await validate(missingDate)).toHaveLength(0);
    expect(await validate(invalidDate)).toHaveLength(0);
  });
});
