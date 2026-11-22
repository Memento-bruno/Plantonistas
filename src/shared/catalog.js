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

// Ficha do plantão
export const SHIFT_TYPES = ['Turno', 'Plantão 12h', 'Plantão 24h', 'Sobreaviso', 'Diária'];
export const SECTORS = ['Pronto atendimento', 'Ambulatório', 'Consultório', 'Enfermaria', 'UTI', 'Centro cirúrgico', 'Domiciliar'];
export const REQUIREMENTS = ['RQE na especialidade', 'ACLS', 'PALS', 'ATLS', 'BLS', 'Experiência em PA', 'Experiência em UTI', 'CNPJ para nota fiscal'];
export const PAY_TERMS = ['No dia do plantão', 'Em até 7 dias', 'Em até 15 dias', 'Em até 30 dias', 'Dia fixo do mês seguinte'];
export const PAY_METHODS = ['PIX', 'PJ com nota fiscal', 'RPA'];
export const PRICE_UNITS = [['turno', 'por turno'], ['hora', 'por hora'], ['diaria', 'por diária']];
export const priceUnitLabel = (u) => (PRICE_UNITS.find((x) => x[0] === u) || PRICE_UNITS[0])[1];

// Consulta pública de registro em cada conselho (verificação manual).
export const COUNCIL_LOOKUP = {
  CRM: 'https://portal.cfm.org.br/busca-medicos/', CRO: 'https://website.cfo.org.br/profissionais-cadastrados/', COREN: 'https://servicos.cofen.gov.br/consulta-publica/',
  CRP: 'https://cadastro.cfp.org.br/', CRN: 'https://cnn.cfn.org.br/application/front-resource/get', CREFITO: 'https://www.coffito.gov.br/nsite/?page_id=2389', CRFa: 'https://www.fonoaudiologia.org.br/', CRF: 'https://www.cff.org.br/', CRBM: 'https://cfbm.gov.br/',
};
