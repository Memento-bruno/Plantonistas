// Catálogo compartilhado entre o app e a API.
export const PROFESSIONS = [
  { id: 'medico', label: 'Médico(a)', council: 'CRM', specialties: ['Clínica geral', 'Pediatria', 'Ginecologia e obstetrícia', 'Cardiologia', 'Dermatologia', 'Ortopedia', 'Psiquiatria', 'Medicina de emergência', 'Medicina da família', 'Endocrinologia'] },
  { id: 'dentista', label: 'Dentista', council: 'CRO', specialties: ['Clínica geral', 'Ortodontia', 'Endodontia', 'Implantodontia', 'Periodontia', 'Odontopediatria', 'Estética', 'Cirurgia bucomaxilofacial'] },
  { id: 'nutricionista', label: 'Nutricionista', council: 'CRN', specialties: ['Nutrição clínica', 'Nutrição esportiva', 'Nutrição materno-infantil', 'Comportamento alimentar'] },
  { id: 'fisioterapeuta', label: 'Fisioterapeuta', council: 'CREFITO', specialties: ['Ortopédica', 'Respiratória', 'Neurológica', 'Pélvica', 'Esportiva', 'RPG'] },
  { id: 'psicologo', label: 'Psicólogo(a)', council: 'CRP', specialties: ['Clínica', 'TCC', 'Psicanálise', 'Infantil', 'Neuropsicologia', 'Casal e família'] },
  { id: 'enfermeiro', label: 'Enfermeiro(a)', council: 'COREN', specialties: ['Urgência e emergência', 'UTI', 'Estética', 'Obstetrícia', 'Saúde da família'] },
  { id: 'fonoaudiologo', label: 'Fonoaudiólogo(a)', council: 'CRFa', specialties: ['Linguagem', 'Audiologia', 'Voz', 'Motricidade orofacial'] },
  { id: 'terapeuta_ocupacional', label: 'Terapeuta ocupacional', council: 'CREFITO', specialties: ['Infantil', 'Reabilitação física', 'Saúde mental'] },
  { id: 'farmaceutico', label: 'Farmacêutico(a)', council: 'CRF', specialties: ['Farmácia clínica', 'Estética'] },
  { id: 'biomedico', label: 'Biomédico(a)', council: 'CRBM', specialties: ['Estética', 'Análises clínicas', 'Imagem'] },
];

export const SPACE_TYPES = [
  { id: 'clinica', label: 'Clínica' },
  { id: 'policlinica', label: 'Policlínica' },
  { id: 'consultorio', label: 'Consultório' },
  { id: 'sala_avulsa', label: 'Salas para aluguel' },
  { id: 'pronto_atendimento', label: 'Pronto atendimento' },
  { id: 'hospital', label: 'Hospital' },
];

export const STRUCTURE_ITEMS = ['Maca', 'Cadeira odontológica', 'Raio-X', 'Ultrassom', 'Autoclave', 'Ar-condicionado', 'Recepção', 'Estacionamento', 'Acessibilidade', 'Wi-Fi', 'Balança de bioimpedância', 'Desfibrilador'];

export const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const SHIFTS = ['Manhã', 'Tarde', 'Noite', 'Madrugada'];
export const UFS = ['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];

export const professionLabel = (id) => PROFESSIONS.find((p) => p.id === id)?.label || id || 'Qualquer profissão';
export const councilFor = (id) => PROFESSIONS.find((p) => p.id === id)?.council || '';
export const spaceTypeLabel = (id) => SPACE_TYPES.find((s) => s.id === id)?.label || id;

// Preço: L = V − V × T
export const netFor = (price, feePct) => Math.round(price * (1 - feePct / 100) * 100) / 100;
