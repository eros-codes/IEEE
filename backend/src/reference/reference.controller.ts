import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../auth/auth.types';
import { CurrentUser, Public, RequirePermission } from '../common/decorators/auth.decorators';
import { ParseBigIntPipe } from '../common/pipes';
import { ActiveSortedDto, CityDto, FacultyMajorsDto, MajorDto, PatchNamedDto, SortedDto, SpecializationDto } from './reference.dto';
import { AdminReferenceService, ReferenceService } from './reference.service';

/** Lists used by the signup/profile forms. Cache-friendly: they rarely change. */
@ApiTags('reference data')
@Public()
@Controller('reference')
export class ReferenceController {
  constructor(private reference: ReferenceService) {}

  @Get('provinces') provinces() {
    return this.reference.provinces();
  }
  @Get('provinces/:id/cities') cities(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.reference.cities(id);
  }
  @Get('faculties') faculties() {
    return this.reference.faculties();
  }
  /** Majors offered by a Tabriz faculty. */
  @Get('faculties/:id/majors') facultyMajors(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.reference.facultyMajors(id);
  }
  /** Full list, for students of other universities. */
  @Get('majors') majors() {
    return this.reference.majors();
  }
  @Get('majors/:id/specializations') specs(@Param('id', ParseBigIntPipe) id: bigint) {
    return this.reference.specs(id);
  }
  @Get('dormitories') dorms() {
    return this.reference.dorms();
  }
}

@ApiTags('admin · reference data')
@RequirePermission('settings.manage')
@Controller('admin/reference')
export class AdminReferenceController {
  constructor(private adminReference: AdminReferenceService) {}

  // provinces
  @Post('provinces') addProvince(@CurrentUser() me: AuthUser, @Body() d: SortedDto) {
    return this.adminReference.addProvince(me, d);
  }
  @Patch('provinces/:id') editProvince(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editProvince(id, d);
  }
  @Delete('provinces/:id') delProvince(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminReference.delProvince(me, id);
  }

  // cities
  @Post('cities') addCity(@Body() d: CityDto) {
    return this.adminReference.addCity(d);
  }
  @Patch('cities/:id') editCity(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editCity(id, d);
  }
  @Delete('cities/:id') delCity(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminReference.delCity(me, id);
  }

  // faculties (inactive ones disappear from forms but stay on old profiles)
  @Get('faculties') allFaculties() {
    return this.adminReference.allFaculties();
  }
  @Post('faculties') addFaculty(@Body() d: ActiveSortedDto) {
    return this.adminReference.addFaculty(d);
  }
  @Patch('faculties/:id') editFaculty(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editFaculty(id, d);
  }
  @Put('faculties/:id/majors') setFacultyMajors(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint, @Body() d: FacultyMajorsDto) {
    return this.adminReference.setFacultyMajors(me, id, d);
  }

  // majors
  @Get('majors') allMajors() {
    return this.adminReference.allMajors();
  }
  @Post('majors') addMajor(@Body() d: MajorDto) {
    return this.adminReference.addMajor(d);
  }
  @Patch('majors/:id') editMajor(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editMajor(id, d);
  }

  // specializations
  @Post('specializations') addSpec(@Body() d: SpecializationDto) {
    return this.adminReference.addSpec(d);
  }
  @Patch('specializations/:id') editSpec(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editSpec(id, d);
  }
  @Delete('specializations/:id') delSpec(@CurrentUser() me: AuthUser, @Param('id', ParseBigIntPipe) id: bigint) {
    return this.adminReference.delSpec(me, id);
  }

  // dormitories
  @Get('dormitories') allDorms() {
    return this.adminReference.allDorms();
  }
  @Post('dormitories') addDorm(@Body() d: ActiveSortedDto) {
    return this.adminReference.addDorm(d);
  }
  @Patch('dormitories/:id') editDorm(@Param('id', ParseBigIntPipe) id: bigint, @Body() d: PatchNamedDto) {
    return this.adminReference.editDorm(id, d);
  }
}
