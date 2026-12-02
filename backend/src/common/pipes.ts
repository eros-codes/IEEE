import { Injectable, PipeTransform } from '@nestjs/common';
import { toBigInt } from './dto/common.dto';

@Injectable()
export class ParseBigIntPipe implements PipeTransform<string, bigint> {
  transform(v: string) {
    return toBigInt(v);
  }
}
