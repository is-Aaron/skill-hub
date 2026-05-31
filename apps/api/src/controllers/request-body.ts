import { BadRequestException } from '@nestjs/common';
import { isRecord } from '@skill-hub/shared';

export function optionalBodyRecord<TRequest extends object>(
  value: unknown,
  label: string
): TRequest | undefined {
  if (value === undefined) return undefined;
  if (!isRecord(value)) {
    throw new BadRequestException(`${label}必须是对象。`);
  }
  return value as TRequest;
}

export function optionalBodyBoolean(value: unknown, label: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new BadRequestException(`${label}必须是布尔值。`);
  }
  return value;
}

export function readUserConfirmation(value: unknown, label: string): boolean {
  return optionalBodyBoolean(value, label) === true;
}
