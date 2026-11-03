import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Inicio } from './inicio';

describe('Inicio público', () => {
  let fixture: ComponentFixture<Inicio>;
  let http: HttpTestingController;
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(Inicio);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());
  it('presenta la portada sin consultar la disponibilidad de la API', async () => {
    await fixture.whenStable();
    http.expectNone('/api/health');
    expect(fixture.nativeElement.querySelector('.connection')).toBeNull();
    expect(fixture.nativeElement.querySelector('h1')).not.toBeNull();
  });
});
