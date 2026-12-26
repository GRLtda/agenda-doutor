import { defineStore } from 'pinia';
import { getGalleryItem, listClinicGallery, listClinicTags } from '@/api/gallery';
import { apiMessage } from '@/utils/apiError';

let lastRequest = 0; // só a busca mais nova vale: filtro trocado no meio descarta a anterior

/** Galeria geral da clínica. A galeria do paciente usa `@/api/gallery` direto. */
export const useGalleryStore = defineStore('gallery', {
    state: () => ({
        clinicGallery: {
            files: [],
            tags: [],
            pagination: {
                total: 0,
                page: 1,
                limit: 30,
                totalPages: 1
            },
            filters: {}
        },
        loading: false,
        error: null,
    }),

    actions: {
        /** `append` junta a próxima parte ao que já está na tela; se ela falhar, o que havia continua. */
        async fetchClinicGallery(params = {}, { append = false } = {}) {
            const request = ++lastRequest;
            this.loading = true;
            this.error = null;
            try {
                const data = await listClinicGallery({
                    page: params.page || 1,
                    limit: params.limit || 30,
                    search: params.search || '',
                    tags: Array.isArray(params.tags) ? params.tags.join(',') : (params.tags || ''),
                    tagMode: params.tagMode || 'or',
                    category: params.category || 'imagens',
                    fileType: params.fileType || 'image',
                    patientId: params.patientId || '',
                    from: params.from || '',
                    to: params.to || '',
                });

                if (request !== lastRequest) return { success: false, stale: true };
                if (append) {
                    const known = new Set(this.clinicGallery.files.map(({ _id }) => _id));
                    this.clinicGallery.files.push(...data.files.filter(({ _id }) => !known.has(_id)));
                } else this.clinicGallery.files = data.files;
                this.clinicGallery.pagination = data.pagination;
                this.clinicGallery.filters = data.filters || {};
                return { success: true, data };
            } catch (err) {
                if (request !== lastRequest) return { success: false, stale: true };
                this.error = apiMessage(err, 'Não foi possível carregar a galeria. Confira a conexão e tente de novo.');
                if (!append) this.clinicGallery.files = [];
                return { success: false, error: this.error };
            } finally {
                if (request === lastRequest) this.loading = false;
            }
        },

        async fetchClinicTags(params = {}) {
            try {
                this.clinicGallery.tags = await listClinicTags({
                    category: params.category || 'imagens',
                    fileType: params.fileType || 'image',
                });
                return { success: true };
            } catch (err) {
                this.error = apiMessage(err, 'Não foi possível carregar as tags da galeria.');
                this.clinicGallery.tags = [];
                return { success: false, error: this.error };
            }
        },

        async fetchGalleryItem(uploadId) {
            try {
                return { success: true, data: await getGalleryItem(uploadId) };
            } catch (err) {
                this.error = apiMessage(err, 'Não foi possível carregar o arquivo.');
                return { success: false, error: this.error };
            }
        },
    }
});
