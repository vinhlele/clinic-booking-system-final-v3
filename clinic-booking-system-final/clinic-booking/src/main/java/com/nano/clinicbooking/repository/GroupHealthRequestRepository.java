package com.nano.clinicbooking.repository;

import com.nano.clinicbooking.model.GroupHealthRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface GroupHealthRequestRepository extends JpaRepository<GroupHealthRequest, Long> {
}
